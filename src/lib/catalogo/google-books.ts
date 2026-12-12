import type { LibroCatalogo } from './tipos'

type RespuestaGoogleBooks = {
  items?: {
    id: string
    volumeInfo?: {
      title?: string
      authors?: string[]
      publisher?: string
      publishedDate?: string
      pageCount?: number
      language?: string
      imageLinks?: { thumbnail?: string; smallThumbnail?: string }
    }
  }[]
}

export async function buscarEnGoogleBooks(isbn13: string): Promise<LibroCatalogo | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY
  if (!apiKey) return null

  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&key=${apiKey}`

  let data: RespuestaGoogleBooks
  try {
    const res = await fetch(url)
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

  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&key=${apiKey}`

  let data: RespuestaPreview
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    data = await res.json()
  } catch {
    return null
  }

  const item = data.items?.[0]
  if (!item || !item.accessInfo?.embeddable) return null

  return item.id
}
