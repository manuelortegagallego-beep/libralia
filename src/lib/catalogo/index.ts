import { buscarEnOpenLibrary } from './open-library'
import { buscarEnGoogleBooks } from './google-books'
import type { LibroCatalogo } from './tipos'

export type { LibroCatalogo }
export { normalizarIsbn } from './isbn'
export { buscarPorTituloEnGoogleBooks } from './google-books'

// Primero Open Library (sin clave); si no da nada útil, Google Books (si hay
// clave configurada). Decidir un proveedor "principal" queda pendiente de la
// prueba con ~200 ISBN reales (CLAUDE.md §6) — por ahora es un simple
// fallback, no una elección definitiva.
export async function buscarEnCatalogo(isbn13: string): Promise<LibroCatalogo | null> {
  const openLibrary = await buscarEnOpenLibrary(isbn13)
  if (openLibrary) {
    // Open Library gana en datos bibliográficos pero no da categorías
    // utilizables (ver el comentario en open-library.ts), así que se le
    // pregunta a Google solo por eso. Es una llamada más, pero cacheada 24 h
    // y solo en el alta por ISBN, que es la vía menos usada.
    const google = await buscarEnGoogleBooks(isbn13)
    return { ...openLibrary, categories: google?.categories ?? [] }
  }

  return buscarEnGoogleBooks(isbn13)
}
