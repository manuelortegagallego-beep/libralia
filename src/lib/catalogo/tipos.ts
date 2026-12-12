export type LibroCatalogo = {
  provider: 'open_library' | 'google_books'
  externalId: string
  isbn13: string
  title: string
  authors: string[]
  publisher: string | null
  year: number | null
  language: string | null
  pages: number | null
  coverUrl: string | null
}
