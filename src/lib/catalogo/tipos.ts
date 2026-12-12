export type LibroCatalogo = {
  provider: 'open_library' | 'google_books'
  externalId: string
  // La búsqueda por título devuelve a menudo volúmenes sin ISBN-13 (ediciones
  // antiguas, digitales o mal catalogadas): se guardan igual, identificados
  // por su id externo.
  isbn13: string | null
  title: string
  authors: string[]
  publisher: string | null
  year: number | null
  language: string | null
  pages: number | null
  coverUrl: string | null
}
