'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { buscarEnCatalogo, normalizarIsbn, type LibroCatalogo } from '@/lib/catalogo'
import { completarCategorias, idsDeCategorias } from '@/lib/catalogo-alta'
import { redirigirSegunCompartir } from '@/lib/compartir-feed'

export type BuscarIsbnState =
  | { error: string }
  | { existente: { workId: string } }
  | { catalogo: LibroCatalogo }
  | { sinResultado: { isbn13: string } }
  | undefined

export async function buscarPorIsbn(
  _prevState: BuscarIsbnState,
  formData: FormData
): Promise<BuscarIsbnState> {
  const isbnRaw = String(formData.get('isbn') ?? '')
  const isbn13 = normalizarIsbn(isbnRaw)
  if (!isbn13) {
    return { error: 'Ese ISBN no es válido (comprueba los dígitos).' }
  }

  const supabase = await createClient()

  // Primero la base propia (ver CLAUDE.md §6): si ya tenemos ese ISBN,
  // vamos directos a la ficha en vez de volver a consultar fuera.
  const { data: edicionExistente } = await supabase
    .from('editions')
    .select('work_id')
    .eq('isbn13', isbn13)
    .maybeSingle()

  if (edicionExistente) {
    return { existente: { workId: edicionExistente.work_id } }
  }

  const libro = await buscarEnCatalogo(isbn13)
  if (libro) {
    return { catalogo: libro }
  }

  return { sinResultado: { isbn13 } }
}

export type CrearDesdeCatalogoState = { error?: string } | undefined

type EstadoInicial = 'lo_quiero' | 'pendiente' | 'leido'

function esEstadoInicial(valor: string): valor is EstadoInicial {
  return valor === 'lo_quiero' || valor === 'pendiente' || valor === 'leido'
}

const ISBN13_RE = /^97[89]\d{10}$/

export async function crearLibroDesdeCatalogo(
  _prevState: CrearDesdeCatalogoState,
  formData: FormData
): Promise<CrearDesdeCatalogoState> {
  const title = String(formData.get('title') ?? '').trim()
  const titleEs = String(formData.get('title_es') ?? '').trim()
  const yearRaw = String(formData.get('year') ?? '').trim()
  const language = String(formData.get('language') ?? '').trim().toLowerCase()
  const isbn13 = String(formData.get('isbn13') ?? '').trim()
  const publisher = String(formData.get('publisher') ?? '').trim()
  const pagesRaw = String(formData.get('pages') ?? '').trim()
  const coverUrl = String(formData.get('cover_url') ?? '').trim()
  const provider = String(formData.get('provider') ?? '').trim()
  const externalId = String(formData.get('external_id') ?? '').trim()
  const autores = String(formData.get('autores') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
  const estado = String(formData.get('estado') ?? '')
  // El usuario ya no elige categorías: vienen del proveedor en un campo
  // oculto y las traduce el diccionario de catalogo/categorias.ts.
  const categorias = String(formData.get('categories') ?? '')
    .split('|')
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 10)

  if (title.length < 1 || title.length > 500) {
    return { error: 'El título es obligatorio.' }
  }
  if (!esEstadoInicial(estado)) {
    return { error: 'Elige un estado inicial.' }
  }
  if (!ISBN13_RE.test(isbn13)) {
    return { error: 'ISBN no válido.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const year = yearRaw && Number.isInteger(Number(yearRaw)) ? Number(yearRaw) : null
  const pages = pagesRaw && Number.isInteger(Number(pagesRaw)) ? Number(pagesRaw) : null

  // Alta con procedencia de catálogo: bloqueada por RLS para usuarios
  // normales a propósito (la política works_insert exige data_source='user').
  // Solo el servidor, con la clave de servicio, puede darlas de alta así
  // (ver CLAUDE.md §6: "Las altas desde APIs externas... service_role desde
  // el servidor").
  const admin = createAdminClient()

  // Puede que otra persona haya guardado este ISBN justo antes: evitamos un duplicado.
  const { data: yaExiste } = await admin
    .from('editions')
    .select('work_id')
    .eq('isbn13', isbn13)
    .maybeSingle()

  if (yaExiste) {
    // La obra ya estaba: puede venir de antes de que guardáramos categorías.
    await completarCategorias(yaExiste.work_id, categorias)
    if (estado === 'leido') {
      redirect(`/libros/${yaExiste.work_id}/leido`)
    }
    const esPrimeraAlta = await anadirAMiBiblioteca(user.id, yaExiste.work_id, estado)
    await redirigirSegunCompartir(supabase, user.id, yaExiste.work_id, 'alta', esPrimeraAlta)
  }

  const { data: work, error: workError } = await admin
    .from('works')
    .insert({
      original_title: title,
      title_es: titleEs || null,
      first_year: year,
      original_language: language || null,
      data_source: 'catalog',
      created_by: user.id,
    })
    .select('id')
    .single()

  if (workError || !work) {
    return { error: 'No se ha podido guardar el libro. Inténtalo de nuevo.' }
  }

  for (const [index, nombre] of autores.entries()) {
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
          .insert({ name: nombre, created_by: user.id })
          .select('id')
          .single()
      ).data?.id

    if (personId) {
      await admin
        .from('work_contributors')
        .insert({ work_id: work.id, person_id: personId, role: 'author', position: index })
    }
  }

  const generoIds = await idsDeCategorias(categorias)
  if (generoIds.length > 0) {
    await admin
      .from('work_genres')
      .insert(generoIds.map((genre_id) => ({ work_id: work.id, genre_id })))
  }

  await admin.from('editions').insert({
    work_id: work.id,
    isbn13,
    publisher: publisher || null,
    language: language || null,
    year,
    pages,
    cover_provider: coverUrl ? provider : null,
    cover_url: coverUrl || null,
    cover_fetched_at: coverUrl ? new Date().toISOString() : null,
    created_by: user.id,
  })

  if (provider && externalId) {
    await admin.from('external_identifiers').insert({
      entity_type: 'work',
      entity_id: work.id,
      provider,
      identifier: externalId,
    })
  }

  if (estado === 'leido') {
    redirect(`/libros/${work.id}/leido`)
  }

  // El libro es nuevo: esta alta es siempre la primera para este usuario.
  await anadirAMiBiblioteca(user.id, work.id, estado)
  await redirigirSegunCompartir(supabase, user.id, work.id, 'alta', true)
}

// Devuelve si esta alta es la primera vez que el libro entra en la
// biblioteca del usuario (ver la misma lógica en libros-actions.ts).
async function anadirAMiBiblioteca(
  userId: string,
  workId: string,
  estado: 'lo_quiero' | 'pendiente'
): Promise<boolean> {
  const supabase = await createClient()

  const { data: existente } = await supabase
    .from('user_books')
    .select('id')
    .eq('user_id', userId)
    .eq('work_id', workId)
    .maybeSingle()

  const ownership = estado === 'pendiente' ? 'owned' : 'not_owned'
  await supabase.from('user_books').upsert(
    { user_id: userId, work_id: workId, reading_status: 'to_read', ownership },
    { onConflict: 'user_id,work_id' }
  )

  return !existente
}
