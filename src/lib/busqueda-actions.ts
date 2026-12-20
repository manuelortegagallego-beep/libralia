'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { registrarLectura, type LibroState } from '@/lib/libros-actions'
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

// Guardar un libro desde la lista de /buscar, sin salir de la pantalla
// (19-12-2026).
//
// Hasta hoy elegir un resultado eran dos pasos y dos cargas: primero la
// ficha, donde se elegía la lista, y después el formulario de la lectura.
// Pero lo que se busca al buscar es guardar el libro, no visitar su ficha:
// ahora la fila despliega el formulario entero ahí mismo y esta acción hace
// las dos cosas de una vez.
//
// No es un flujo nuevo: resuelve la obra (la de casa, o la del catálogo que
// hay que crear) y a partir de ahí llama a `registrarLectura`, que es la
// misma función de siempre, con sus validaciones, su clamp de visibilidad y
// su `volver`. Aquí no se decide nada de privacidad.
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

  // Un resultado que ya estaba en Libralia trae su id; uno de Google trae
  // sus datos en campos ocultos y hay que darlo de alta antes.
  const workIdRaw = String(formData.get('work_id') ?? '').trim()
  let workId: string | null = UUID_RE.test(workIdRaw) ? workIdRaw : null

  if (!workId) {
    const libro = leerLibro(formData)
    if (!libro) {
      return { error: 'Ese resultado no era válido. Prueba con otro.' }
    }
    const obraExistente = await buscarObraExistente(libro)
    if (obraExistente) {
      // La obra ya estaba: puede venir de antes de que guardáramos
      // categorías.
      await completarCategorias(obraExistente, libro.categories)
    }
    workId = obraExistente ?? (await guardarLibroDeCatalogo(user.id, libro))
  }

  if (!workId) {
    return { error: 'No hemos podido guardar el libro. Inténtalo de nuevo.' }
  }

  // El ancla la pone aqui, no el formulario: un resultado de Google se
  // guarda y entonces pasa a ser un resultado de casa, con otra fila y otro
  // id, asi que el `#r-…` que llevaba el formulario ya no existiria al
  // volver y se aterrizaria arriba del todo. `registrarLectura` se encarga
  // de validar que la ruta es interna (volver.ts), como siempre.
  const volver = String(formData.get('volver') ?? '').split('#')[0]
  if (volver) {
    formData.set('volver', `${volver}#r-${workId}`)
  }

  return registrarLectura(workId, prevState, formData)
}
