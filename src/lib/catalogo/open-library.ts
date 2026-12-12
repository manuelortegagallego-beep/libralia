import type { LibroCatalogo } from './tipos'

// Open Library pide identificarse con un User-Agent descriptivo (ver CLAUDE.md §6).
const USER_AGENT = 'Libralia/0.1 (+https://github.com/manuelortegagallego-beep/libralia)'

type RespuestaOpenLibrary = Record<
  string,
  {
    title?: string
    authors?: { name: string }[]
    publishers?: { name: string }[]
    publish_date?: string
    number_of_pages?: number
    cover?: { medium?: string; large?: string }
  }
>

export async function buscarEnOpenLibrary(isbn13: string): Promise<LibroCatalogo | null> {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=data`

  let data: RespuestaOpenLibrary
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
    if (!res.ok) return null
    data = await res.json()
  } catch {
    return null
  }

  const libro = data[`ISBN:${isbn13}`]
  if (!libro || !libro.title) return null

  return {
    provider: 'open_library',
    externalId: `ISBN:${isbn13}`,
    isbn13,
    title: libro.title,
    authors: (libro.authors ?? []).map((a) => a.name),
    publisher: libro.publishers?.[0]?.name ?? null,
    year: extraerAnio(libro.publish_date),
    language: null, // este endpoint no da el idioma de forma fiable
    pages: libro.number_of_pages ?? null,
    coverUrl: libro.cover?.large ?? libro.cover?.medium ?? null,
  }
}

function extraerAnio(publishDate: string | undefined): number | null {
  if (!publishDate) return null
  const m = publishDate.match(/\d{4}/)
  return m ? Number(m[0]) : null
}
