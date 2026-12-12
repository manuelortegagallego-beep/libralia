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
  if (openLibrary) return openLibrary

  return buscarEnGoogleBooks(isbn13)
}
