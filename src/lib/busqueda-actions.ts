'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { LibroCatalogo } from '@/lib/catalogo'
import {
  buscarObraExistente,
  completarCategorias,
  guardarLibroDeCatalogo,
} from '@/lib/catalogo-alta'
import { redirigirSegunCompartir } from '@/lib/compartir-feed'

// Alta desde un resultado del catálogo externo elegido en /buscar. Los datos
// del libro viajan en campos ocultos del formulario: el usuario ya los ha
// visto en pantalla, y así no hace falta volver a consultar a Google para
// guardarlo.

type EstadoInicial = 'lo_quiero' | 'pendiente' | 'leido'

function esEstadoInicial(valor: string): valor is EstadoInicial {
  return valor === 'lo_quiero' || valor === 'pendiente' || valor === 'leido'
}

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

export async function anadirDesdeCatalogo(formData: FormData) {
  const libro = leerLibro(formData)
  if (!libro) {
    redirect('/buscar?error=catalogo')
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const estadoRaw = String(formData.get('estado') ?? '').trim()
  const estado = esEstadoInicial(estadoRaw) ? estadoRaw : null

  const obraExistente = await buscarObraExistente(libro)
  if (obraExistente) {
    // La obra ya estaba: puede venir de antes de que guardáramos categorías.
    await completarCategorias(obraExistente, libro.categories)
  }
  const workId = obraExistente ?? (await guardarLibroDeCatalogo(user.id, libro))

  if (!workId) {
    redirect('/buscar?error=guardar')
  }

  // Sin estado elegido, la ficha es la que ofrece los tres CTA.
  if (!estado) {
    redirect(`/libros/${workId}`)
  }

  if (estado === 'leido') {
    // La valoración y la reseña se capturan en su propio formulario.
    redirect(`/libros/${workId}/leido`)
  }

  const { data: existente } = await supabase
    .from('user_books')
    .select('id')
    .eq('user_id', user.id)
    .eq('work_id', workId)
    .maybeSingle()

  await supabase.from('user_books').upsert(
    {
      user_id: user.id,
      work_id: workId,
      reading_status: 'to_read',
      ownership: estado === 'pendiente' ? 'owned' : 'not_owned',
    },
    { onConflict: 'user_id,work_id' }
  )

  await redirigirSegunCompartir(supabase, user.id, workId, 'alta', !existente)
}
