'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  actualizarEstado,
  marcarLeidoRapido,
  registrarLectura,
  type LibroState,
} from '@/lib/libros-actions'
import type { LibroCatalogo } from '@/lib/catalogo'
import {
  buscarObraExistente,
  completarCategorias,
  guardarLibroDeCatalogo,
} from '@/lib/catalogo-alta'

// Alta desde un resultado del catálogo externo elegido en /buscar. Los datos
// del libro viajan en campos ocultos del formulario: el usuario ya los ha
// visto en pantalla, y así no hace falta volver a consultar a Google para
// guardarlo.
//
// `anadirDesdeCatalogo`, que daba de alta y mandaba a la ficha o al
// formulario de lectura, se borró el 19-12-2026 al desplegarse el formulario
// dentro de la propia lista: una acción de servidor exportada sigue siendo un
// endpoint aunque ya no la llame nadie.

const ISBN13_RE = /^97[89]\d{10}$/

function leerLibro(formData: FormData): LibroCatalogo | null {
  const title = String(formData.get('title') ?? '').trim()
  const provider = String(formData.get('provider') ?? '').trim()
  const externalId = String(formData.get('external_id') ?? '').trim()
  if (!title || title.length > 500) return null
  if (provider !== 'google_books' && provider !== 'open_library') return null
  if (!externalId || externalId.length > 200) return null

  const isbn13 = String(formData.get('isbn13') ?? '').trim()
  const year = Number(String(formData.get('year') ?? '').trim())
  const pages = Number(String(formData.get('pages') ?? '').trim())
  const language = String(formData.get('language') ?? '')
    .trim()
    .toLowerCase()
  const coverUrl = String(formData.get('cover_url') ?? '').trim()

  return {
    provider,
    externalId,
    isbn13: ISBN13_RE.test(isbn13) ? isbn13 : null,
    title,
    authors: String(formData.get('authors') ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, 10),
    publisher: String(formData.get('publisher') ?? '').trim() || null,
    year: Number.isInteger(year) && year >= 1400 && year <= 2200 ? year : null,
    language: /^[a-z]{2,3}$/.test(language) ? language : null,
    pages: Number.isInteger(pages) && pages > 0 ? pages : null,
    coverUrl: coverUrl.startsWith('https://') ? coverUrl : null,
    // Las categorías viajan en un campo oculto, igual que el resto de los
    // datos del libro, para no volver a preguntarle a Google al guardar. No
    // se validan una a una: el diccionario de catalogo/categorias.ts solo
    // reconoce etiquetas de su lista y descarta todo lo demás.
    categories: String(formData.get('categories') ?? '')
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, 10),
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Resolver a qué obra se refiere un resultado de /buscar: la de casa trae su
// id en un campo oculto; la de Google trae sus datos y hay que darla de alta.
//
// Está aparte porque lo necesitan los dos botones del modal de un resultado,
// y porque es el único punto donde un resultado externo se convierte en una
// obra de nuestro catálogo.
async function resolverObra(formData: FormData, userId: string): Promise<string | null> {
  const workIdRaw = String(formData.get('work_id') ?? '').trim()
  if (UUID_RE.test(workIdRaw)) return workIdRaw

  const libro = leerLibro(formData)
  if (!libro) return null

  const obraExistente = await buscarObraExistente(libro)
  if (obraExistente) {
    // La obra ya estaba: puede venir de antes de que guardáramos categorías.
    await completarCategorias(obraExistente, libro.categories)
    return obraExistente
  }
  return guardarLibroDeCatalogo(userId, libro)
}

// Los dos botones del modal de un resultado de búsqueda (29-12-2026).
//
// Un resultado se lleva ahora a la biblioteca con los MISMOS botones que en
// el resto de la app —"Lo he leído" y "Me lo apunto"—, y no con un formulario
// desplegado dentro de la lista, que es lo que se hacía desde el 19-12-2026 y
// convertía la búsqueda en la única pantalla con su propia manera de añadir
// un libro.
//
// Lo único que esta acción añade a lo que ya existía es el paso previo: dar
// de alta la obra si venía de Google. A partir de ahí no hay nada nuevo —
// "Lo he leído" va al formulario de siempre y "Me lo apunto" llama a
// `actualizarEstado`, con sus validaciones y su `volver`. Aquí no se decide
// nada de privacidad.
// Los CUATRO estados, desde el 31-12-2026 (§4.23). Antes eran dos, y "Lo he
// leído" llevaba al formulario: justo en los resultados de Google, que es
// donde más se nota, porque un libro que todavía no está en el catálogo es el
// caso corriente de alguien que añade su primero. Lo cazó smoke60.
export async function accionDesdeCatalogo(
  destino: 'leido' | 'leyendo' | 'pendiente' | 'lo_quiero',
  formData: FormData
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const workId = await resolverObra(formData, user.id)
  if (!workId) {
    // Sin obra no hay nada que hacer y no hay dónde enseñar un error: el
    // modal ya se habrá cerrado con la navegación. Se vuelve a la búsqueda.
    redirect(volverLimpio(formData) || '/buscar')
  }

  // El ancla se recalcula aquí: un resultado de Google pasa a ser una obra de
  // casa con otro id, así que el `#r-…` que traía el formulario ya no existe
  // al volver y se aterrizaría arriba del todo.
  const volver = `${volverLimpio(formData)}#r-${workId}`

  formData.set('volver', volver)

  if (destino === 'leido') {
    // Un "+ Añadir" que llegó desde Biblioteca con `?estado=` manda a qué
    // pestaña va el libro, y eso gana sobre el botón que se pulse: es lo que
    // el usuario pidió antes de llegar aquí (§5.2).
    const estado = String(formData.get('estado_inicial') ?? '')
    if (estado === 'pendiente' || estado === 'lo_quiero') {
      formData.set('estado', estado)
      return actualizarEstado(workId, formData)
    }
    formData.set('estado', 'leido')
    return marcarLeidoRapido(workId, formData)
  }

  formData.set('estado', destino)
  return actualizarEstado(workId, formData)
}

function volverLimpio(formData: FormData): string {
  return String(formData.get('volver') ?? '').split('#')[0]
}

// Alta desde la vista previa de un volumen de Google (`/catalogo/google/[id]`,
// 26-12-2026), que es la única pantalla que sigue teniendo el formulario
// entero: ahí ya has entrado a mirar el libro y lo siguiente es guardarlo con
// su valoración si quieres.
//
// En /buscar ya no se usa: desde el 29-12-2026 los resultados se añaden con
// los dos botones del modal, como en el resto de la app.
//
// Resuelve la obra (la de casa, o la del catálogo que hay que crear) y a
// partir de ahí llama a `registrarLectura`, que es la misma función de
// siempre, con sus validaciones, su clamp de visibilidad y su `volver`. Aquí
// no se decide nada de privacidad.
export async function guardarDesdeBusqueda(
  prevState: LibroState,
  formData: FormData
): Promise<LibroState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const workId = await resolverObra(formData, user.id)
  if (!workId) {
    return { error: 'No hemos podido guardar el libro. Inténtalo de nuevo.' }
  }

  const volver = volverLimpio(formData)
  if (volver) {
    formData.set('volver', `${volver}#r-${workId}`)
  }

  return registrarLectura(workId, prevState, formData)
}
