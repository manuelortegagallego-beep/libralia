import { createAdminClient } from '@/lib/supabase/admin'
import type { LibroCatalogo } from '@/lib/catalogo'
import { generosDesdeCategorias } from '@/lib/catalogo/categorias'
import { categoriasDeGoogle } from '@/lib/catalogo/google-books'

// Altas con procedencia de catálogo (data_source = 'catalog'). RLS se las
// prohíbe a propósito a los usuarios normales (la política works_insert exige
// data_source = 'user'), así que solo el servidor, con la clave de servicio,
// puede escribirlas. Este módulo es el único sitio donde se hace, y lo usan
// tanto el alta por ISBN como el alta desde la búsqueda por título.

// Si ya tenemos el libro, devuelve su obra en vez de duplicarla: por ISBN-13
// cuando lo hay y, si no, por el id del proveedor externo.
export async function buscarObraExistente(libro: LibroCatalogo): Promise<string | null> {
  const admin = createAdminClient()

  if (libro.isbn13) {
    const { data } = await admin
      .from('editions')
      .select('work_id')
      .eq('isbn13', libro.isbn13)
      .maybeSingle()
    if (data) return resolverFusion(data.work_id)
  }

  const { data: externo } = await admin
    .from('external_identifiers')
    .select('entity_id')
    .eq('entity_type', 'work')
    .eq('provider', libro.provider)
    .eq('identifier', libro.externalId)
    .maybeSingle()

  return externo ? resolverFusion(externo.entity_id) : null
}

// Una obra puede haberse fusionado en otra: la ficha de la fusionada ya no
// existe, así que se devuelve siempre la que queda.
async function resolverFusion(workId: string): Promise<string | null> {
  const admin = createAdminClient()
  let actual = workId

  for (let saltos = 0; saltos < 5; saltos++) {
    const { data } = await admin
      .from('works')
      .select('merged_into')
      .eq('id', actual)
      .maybeSingle()
    if (!data) return null
    if (!data.merged_into) return actual
    actual = data.merged_into
  }

  return null
}

// Traduce las categorías del proveedor a ids de nuestra lista cerrada de
// géneros. El usuario ya no elige categorías en las altas de catálogo: las
// pone el proveedor y las traduce siempre igual el diccionario de
// catalogo/categorias.ts.
export async function idsDeCategorias(categorias: string[]): Promise<number[]> {
  const slugs = generosDesdeCategorias(categorias)
  if (slugs.length === 0) return []

  const admin = createAdminClient()
  const { data } = await admin.from('genres').select('id, slug').in('slug', slugs)

  // Se respeta el orden del diccionario (de más específico a menos), no el
  // que devuelva la base.
  return slugs
    .map((slug) => (data ?? []).find((g) => g.slug === slug)?.id)
    .filter((id): id is number => typeof id === 'number')
}

// `works.categories_reviewed_at` dice que las categorías de esa obra se
// repasaron a mano (27-12-2026). Mientras esté puesta, lo que diga Google no
// cuenta: fue justo Google quien marcó «Patria» y «Cometas en el cielo» como
// infantiles. La columna no se escribe desde la aplicación —`works` no tiene
// política de UPDATE y `authenticated` no tiene el grant—, solo desde
// `scripts/aplicar-categorias.mjs` con la clave de servicio.
async function yaRevisada(
  admin: ReturnType<typeof createAdminClient>,
  workId: string
): Promise<boolean> {
  const { data } = await admin
    .from('works')
    .select('categories_reviewed_at')
    .eq('id', workId)
    .maybeSingle()

  return Boolean(data?.categories_reviewed_at)
}

// Una obra que ya estaba en nuestra base no pasa por el alta, así que se
// quedaría sin categoría para siempre. Si no tiene ninguna y el proveedor nos
// acaba de dar una, se le pone: no cuesta una llamada más, los datos ya vienen
// en la mano. Si ya tiene, no se toca (puede haberla puesto alguien a mano).
export async function completarCategorias(
  workId: string,
  categorias: string[]
): Promise<void> {
  if (categorias.length === 0) return

  const admin = createAdminClient()

  // Una obra revisada a mano no se toca, ni aunque se haya quedado sin
  // ninguna categoría: si se decidió que ninguna encaja, Google no puede
  // deshacerlo por detrás (27-12-2026, CLAUDE.md §6).
  if (await yaRevisada(admin, workId)) return

  const { data: yaTiene } = await admin
    .from('work_genres')
    .select('work_id')
    .eq('work_id', workId)
    .limit(1)

  if (yaTiene && yaTiene.length > 0) return

  const generoIds = await idsDeCategorias(categorias)
  if (generoIds.length === 0) return

  await admin
    .from('work_genres')
    .insert(generoIds.map((genre_id, position) => ({ work_id: workId, genre_id, position })))
}

// Última red: una obra que ya estaba en Libbook sin categoría no pasa por
// ningún alta (se elige de la lista "En Libbook" y se va derecho a la ficha),
// así que se quedaría sin ella para siempre. Al abrir su ficha se le pregunta
// a Google una vez y se guarda.
//
// No se desboca: solo se intenta con obras de catálogo que no tengan ninguna
// categoría, y la consulta a Google va por el `fetch` cacheado 24 h, así que
// una obra gasta como mucho una llamada al día aunque la abran cien veces.
// Ya no se llama desde la ficha (14-12-2026, ver el comentario allí): costaba
// una llamada a Google en cada visita y no rellenaba nada que no estuviera ya
// cubierto por el alta. Se mantiene por si hace falta un relleno al vuelo.
export async function asegurarCategorias(
  workId: string,
  dataSource: string | null
): Promise<boolean> {
  if (dataSource !== 'catalog') return false

  const admin = createAdminClient()

  if (await yaRevisada(admin, workId)) return false

  const { data: tiene } = await admin
    .from('work_genres')
    .select('work_id')
    .eq('work_id', workId)
    .limit(1)
  if (tiene && tiene.length > 0) return false

  const { data: externo } = await admin
    .from('external_identifiers')
    .select('identifier')
    .eq('entity_type', 'work')
    .eq('entity_id', workId)
    .eq('provider', 'google_books')
    .maybeSingle()

  const { data: edicion } = await admin
    .from('editions')
    .select('isbn13')
    .eq('work_id', workId)
    .not('isbn13', 'is', null)
    .limit(1)
    .maybeSingle()

  const categorias = await categoriasDeGoogle(
    externo?.identifier ?? null,
    edicion?.isbn13 ?? null
  )
  if (categorias.length === 0) return false

  const generoIds = await idsDeCategorias(categorias)
  if (generoIds.length === 0) return false

  await admin
    .from('work_genres')
    .insert(generoIds.map((genre_id, position) => ({ work_id: workId, genre_id, position })))

  return true
}

export async function guardarLibroDeCatalogo(
  userId: string,
  libro: LibroCatalogo
): Promise<string | null> {
  const admin = createAdminClient()

  const { data: work, error: workError } = await admin
    .from('works')
    .insert({
      original_title: libro.title,
      first_year: libro.year,
      original_language: libro.language,
      data_source: 'catalog',
      created_by: userId,
    })
    .select('id')
    .single()

  if (workError || !work) return null

  for (const [index, nombre] of libro.authors.entries()) {
    // Reutiliza a la persona si ya existe con ese nombre exacto (sin
    // distinguir mayúsculas); la deduplicación más fina queda para la fase
    // con ayuda de IA.
    const { data: personaExistente } = await admin
      .from('persons')
      .select('id')
      .ilike('name', nombre)
      .maybeSingle()

    const personId =
      personaExistente?.id ??
      (
        await admin
          .from('persons')
          .insert({ name: nombre, created_by: userId })
          .select('id')
          .single()
      ).data?.id

    if (personId) {
      await admin
        .from('work_contributors')
        .insert({ work_id: work.id, person_id: personId, role: 'author', position: index })
    }
  }

  const generoIds = await idsDeCategorias(libro.categories)
  if (generoIds.length > 0) {
    await admin
      .from('work_genres')
      .insert(generoIds.map((genre_id, position) => ({ work_id: work.id, genre_id, position })))
  }

  // La edición guarda el ISBN cuando lo hay; sin él sigue siendo útil como
  // contexto (editorial, año, portada) y es lo que la ficha enseña.
  await admin.from('editions').insert({
    work_id: work.id,
    isbn13: libro.isbn13,
    publisher: libro.publisher,
    language: libro.language,
    year: libro.year,
    pages: libro.pages,
    cover_provider: libro.coverUrl ? libro.provider : null,
    cover_url: libro.coverUrl,
    cover_fetched_at: libro.coverUrl ? new Date().toISOString() : null,
    created_by: userId,
  })

  // Procedencia siempre (CLAUDE.md §6): proveedor + id externo.
  await admin.from('external_identifiers').insert({
    entity_type: 'work',
    entity_id: work.id,
    provider: libro.provider,
    identifier: libro.externalId,
  })

  return work.id
}
