import type { LibroCatalogo } from './tipos'

type VolumenGoogleBooks = {
  id: string
  volumeInfo?: {
    title?: string
    subtitle?: string
    authors?: string[]
    publisher?: string
    publishedDate?: string
    pageCount?: number
    language?: string
    categories?: string[]
    description?: string
    industryIdentifiers?: { type?: string; identifier?: string }[]
    imageLinks?: { thumbnail?: string; smallThumbnail?: string }
  }
}

type RespuestaGoogleBooks = {
  items?: VolumenGoogleBooks[]
}

export async function buscarEnGoogleBooks(isbn13: string): Promise<LibroCatalogo | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY
  if (!apiKey) return null

  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&country=ES&key=${apiKey}`

  let data: RespuestaGoogleBooks
  try {
    // Catálogo público, igual para todo el mundo: se puede cachear.
    const res = await fetch(url, { next: { revalidate: 86400 } })
    if (!res.ok) return null
    data = await res.json()
  } catch {
    return null
  }

  const item = data.items?.[0]
  const info = item?.volumeInfo
  if (!item || !info?.title) return null

  return {
    provider: 'google_books',
    externalId: item.id,
    isbn13,
    title: info.title,
    authors: info.authors ?? [],
    publisher: info.publisher ?? null,
    year: extraerAnio(info.publishedDate),
    language: info.language ?? null,
    pages: info.pageCount ?? null,
    coverUrl: info.imageLinks?.thumbnail?.replace('http://', 'https://') ?? null,
    categories: info.categories ?? [],
  }
}

// Búsqueda por título (CLAUDE.md §6: para esto usamos solo Google Books, no
// Open Library). Devuelve varias opciones para que el usuario elija; el
// navegador nunca llama a Google directamente, siempre pasa por aquí.
export async function buscarPorTituloEnGoogleBooks(
  texto: string,
  limite = 10
): Promise<LibroCatalogo[]> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY
  const q = texto.trim()
  if (!apiKey || q.length < 2) return []

  // Un poco más de los que se enseñan, solo para compensar los duplicados
  // que se quitan después. Google no da más de 40 por consulta, así que por
  // encima de eso hay que pedir una segunda página con `startIndex`: es lo
  // que hace "Ver más resultados", donde antes se pedían 34 y, tras quitar
  // las ediciones repetidas del mismo título, quedaban poco más que los 10
  // de la primera vuelta (19-12-2026).
  const pedidos = limite + 4
  const paginas = Math.min(Math.ceil(pedidos / 40), 2)

  const url = (desde: number) =>
    'https://www.googleapis.com/books/v1/volumes' +
    `?q=${encodeURIComponent(q)}` +
    `&startIndex=${desde}` +
    `&maxResults=${Math.min(pedidos - desde, 40)}` +
    '&printType=books' +
    '&orderBy=relevance' +
    // Fija el mercado; el idioma no se restringe, solo se prioriza después.
    '&country=ES' +
    `&key=${apiKey}`

  // Se cachea un día: la respuesta es la misma para todo el mundo (es
  // catálogo público, no datos de nadie), así que no choca con la regla de
  // no cachear respuestas dependientes del usuario, y ahorra cuota.
  const respuestas = await Promise.all(
    Array.from({ length: paginas }, async (_, i): Promise<RespuestaGoogleBooks> => {
      try {
        const res = await fetch(url(i * 40), { next: { revalidate: 86400 } })
        if (!res.ok) return {}
        return await res.json()
      } catch {
        return {}
      }
    })
  )
  const data: RespuestaGoogleBooks = {
    items: respuestas.flatMap((r) => r.items ?? []),
  }

  const vistos = new Set<string>()
  const resultados: LibroCatalogo[] = []

  for (const item of data.items ?? []) {
    const libro = aLibroCatalogo(item)
    if (!libro) continue

    // Google devuelve el mismo libro varias veces (una por edición): nos
    // quedamos con la primera de cada título+autor, que es la más relevante.
    const clave = `${libro.title.toLowerCase()}|${libro.authors.join(',').toLowerCase()}`
    if (vistos.has(clave)) continue
    vistos.add(clave)

    resultados.push(libro)
  }

  // Google ordena según dónde esté el servidor, y desde Vercel colaba
  // ediciones en inglés por delante del original español. Se reordena
  // *después* de recortar, para no cambiar qué libros salen (subir españoles
  // de más abajo del ranking metía resultados sin relación): solo suben los
  // que ya estaban, conservando su orden dentro de cada grupo.
  return resultados
    .slice(0, limite)
    .map((libro, orden) => ({ libro, orden }))
    .sort((a, b) => {
      const esA = a.libro.language === 'es' ? 0 : 1
      const esB = b.libro.language === 'es' ? 0 : 1
      return esA - esB || a.orden - b.orden
    })
    .map(({ libro }) => libro)
}

// Un volumen concreto por su id de Google (26-12-2026).
//
// Lo pide la vista previa de catálogo, `/catalogo/google/[id]`: desde el
// 26-12-2026 un resultado de la búsqueda se puede ABRIR antes de añadirlo,
// y para eso hay que poder recuperarlo por su id sin volver a buscar.
//
// Devuelve además la sinopsis, que la búsqueda por título no usa: en una
// fila de resultados no cabe, y en una ficha es lo que se viene a leer.
//
// Como el resto del módulo: el navegador NUNCA llama a Google (§6), la
// respuesta se cachea 24 h y va con `country=ES`.
export async function buscarVolumenGoogle(
  volumeId: string
): Promise<(LibroCatalogo & { description: string | null }) | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY
  if (!apiKey) return null

  // El id va dentro de la RUTA, no de la query, así que se valida antes de
  // pegarlo: los de Google son alfanuméricos con guiones. Sin esto, un id
  // con `../` dentro apuntaría la petición a otro endpoint de Google.
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(volumeId)) return null

  const url = `https://www.googleapis.com/books/v1/volumes/${volumeId}?country=ES&key=${apiKey}`

  let item: VolumenGoogleBooks
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } })
    if (!res.ok) return null
    item = await res.json()
  } catch {
    return null
  }

  const libro = aLibroCatalogo(item)
  if (!libro) return null

  return { ...libro, description: item.volumeInfo?.description ?? null }
}

function aLibroCatalogo(item: VolumenGoogleBooks): LibroCatalogo | null {
  const info = item.volumeInfo
  if (!info?.title) return null

  const titulo = info.subtitle ? `${info.title}: ${info.subtitle}` : info.title

  return {
    provider: 'google_books',
    externalId: item.id,
    isbn13: extraerIsbn13(info.industryIdentifiers),
    title: titulo,
    authors: info.authors ?? [],
    publisher: info.publisher ?? null,
    year: extraerAnio(info.publishedDate),
    language: info.language ?? null,
    pages: info.pageCount ?? null,
    coverUrl: info.imageLinks?.thumbnail?.replace('http://', 'https://') ?? null,
    categories: info.categories ?? [],
  }
}

const ISBN13_RE = /^97[89]\d{10}$/

function extraerIsbn13(
  ids: { type?: string; identifier?: string }[] | undefined
): string | null {
  for (const id of ids ?? []) {
    const valor = (id.identifier ?? '').replace(/[^0-9Xx]/g, '')
    if (id.type === 'ISBN_13' && ISBN13_RE.test(valor)) return valor
  }
  return null
}

function extraerAnio(publishedDate: string | undefined): number | null {
  if (!publishedDate) return null
  const m = publishedDate.match(/\d{4}/)
  return m ? Number(m[0]) : null
}

// Solo las categorías de un volumen concreto, para completar obras que
// entraron en Libbook antes de que las guardáramos. Primero por id de
// volumen (exacto) y, si no lo hay, por ISBN.
export async function categoriasDeGoogle(
  volumenId: string | null,
  isbn13: string | null
): Promise<string[]> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY
  if (!apiKey) return []

  const urls = [
    volumenId
      ? `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(volumenId)}?country=ES&key=${apiKey}`
      : null,
    isbn13
      ? `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&country=ES&key=${apiKey}`
      : null,
  ].filter((u): u is string => u !== null)

  for (const url of urls) {
    try {
      // Cacheado un día: así una obra gasta como mucho una llamada diaria
      // por mucho que se abra su ficha.
      const res = await fetch(url, { next: { revalidate: 86400 } })
      if (!res.ok) continue
      const data = (await res.json()) as VolumenGoogleBooks & RespuestaGoogleBooks
      const cats = data.volumeInfo?.categories ?? data.items?.[0]?.volumeInfo?.categories
      if (cats && cats.length > 0) return cats
    } catch {
      continue
    }
  }

  return []
}

type RespuestaPreview = {
  items?: { id: string; accessInfo?: { embeddable?: boolean } }[]
}

// Para la vista previa incrustada: solo vale un volumen que Google marque
// como "embeddable" (si no, el iframe solo muestra la ficha de compra, sin
// páginas que leer).
export async function buscarIdPreviable(isbn13: string): Promise<string | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY
  if (!apiKey) return null

  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&country=ES&key=${apiKey}`

  let data: RespuestaPreview
  try {
    // Catálogo público, igual para todo el mundo: se puede cachear.
    const res = await fetch(url, { next: { revalidate: 86400 } })
    if (!res.ok) return null
    data = await res.json()
  } catch {
    return null
  }

  const item = data.items?.[0]
  if (!item || !item.accessInfo?.embeddable) return null

  return item.id
}
