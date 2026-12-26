import type { LibroCatalogo } from "@/lib/catalogo/tipos";

// Los datos de un libro del catálogo externo, en campos ocultos, para que la
// acción de guardar pueda crear la obra sin volver a preguntarle a Google.
//
// Vive aquí desde el 26-12-2026 porque lo usan DOS sitios: la fila de
// resultados de /buscar y la vista previa /catalogo/google/[id]. Estaba
// dentro de buscar/page.tsx y duplicarlo habría sido el primer paso para que
// los dos formularios divergieran.
export function CamposCatalogo({ libro }: { libro: LibroCatalogo }) {
  return (
    <>
      <input type="hidden" name="provider" value={libro.provider} />
      <input type="hidden" name="external_id" value={libro.externalId} />
      <input type="hidden" name="title" value={libro.title} />
      <input type="hidden" name="authors" value={libro.authors.join(", ")} />
      <input type="hidden" name="isbn13" value={libro.isbn13 ?? ""} />
      <input type="hidden" name="publisher" value={libro.publisher ?? ""} />
      <input type="hidden" name="year" value={libro.year ?? ""} />
      <input type="hidden" name="language" value={libro.language ?? ""} />
      <input type="hidden" name="pages" value={libro.pages ?? ""} />
      <input type="hidden" name="cover_url" value={libro.coverUrl ?? ""} />
      <input type="hidden" name="categories" value={libro.categories.join("|")} />
    </>
  );
}
