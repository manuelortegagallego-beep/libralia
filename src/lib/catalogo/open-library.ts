import type { LibroCatalogo } from './tipos'

// Open Library pide identificarse con un User-Agent descriptivo (ver CLAUDE.md §6).
const USER_AGENT = 'Libbook/0.1 (+https://github.com/manuelortegagallego-beep/libralia)'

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
    // 24 h de caché, como las cinco consultas a Google (28-12-2026). Hasta
    // hoy esta era la única llamada al catálogo SIN caché, y desde Next 15 lo
    // que no se marca no se cachea: cada escaneo de un código de barras le
    // pegaba una petición nueva a Open Library, que es justo el proveedor que
    // CLAUDE.md §6 señala por tener "límites bajos por defecto" y pedir que se
    // cachee siempre. La caché es del servidor y compartida, así que dos
    // personas que escanean el mismo ISBN el mismo día son una sola petición.
    // Coste: una ficha corregida en Open Library tarda hasta un día en
    // vernos, lo mismo que ya aceptamos con Google.
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      next: { revalidate: 86400 },
    })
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
    // Las materias de Open Library se descartan a propósito. Medido sobre 15
    // libros españoles: solo 2 traían materias, y en los dos la traducción
    // salía mal ("Rayuela" como novela negra, por sus materias "Fiction,
    // thrillers, suspense"; "La ladrona de libros" como historia e infantil).
    // Mezclan género, tema, idioma y formato sin distinguirlos, así que no
    // sirven para categorizar. Las categorías las pone Google en
    // buscarEnCatalogo.
    categories: [],
  }
}

function extraerAnio(publishDate: string | undefined): number | null {
  if (!publishDate) return null
  const m = publishDate.match(/\d{4}/)
  return m ? Number(m[0]) : null
}
