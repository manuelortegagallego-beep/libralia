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

  const url =
    'https://www.googleapis.com/books/v1/volumes' +
    `?q=${encodeURIComponent(q)}` +
    // Se piden más de los que se enseñan: luego se quitan duplicados y se
    // suben los libros en español, así que hace falta margen.
    `&maxResults=${Math.min(Math.max(limite * 3, 10), 40)}` +
    '&printType=books' +
    '&orderBy=relevance' +
    // Fija el mercado; el idioma no se restringe, solo se prioriza después.
    '&country=ES' +
    `&key=${apiKey}`

  let data: RespuestaGoogleBooks
  try {
    // Se cachea un día: la respuesta es la misma para todo el mundo (es
    // catálogo público, no datos de nadie), así que no choca con la regla de
    // no cachear respuestas dependientes del usuario, y ahorra cuota.
    const res = await fetch(url, { next: { revalidate: 86400 } })
    if (!res.ok) return []
    data = await res.json()
  } catch {
    return []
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
  // ediciones en inglés por delante del original español. En vez de
  // restringir el idioma (dejaría fuera lo que se lee en inglés), se suben
  // los libros en español conservando el orden de relevancia dentro de cada
  // grupo.
  return resultados
    .map((libro, orden) => ({ libro, orden }))
    .sort((a, b) => {
      const esA = a.libro.language === 'es' ? 0 : 1
      const esB = b.libro.language === 'es' ? 0 : 1
      return esA - esB || a.orden - b.orden
    })
    .slice(0, limite)
    .map(({ libro }) => libro)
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
