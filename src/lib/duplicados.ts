import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizarTitulo } from "@/lib/sugerencias";

// "Ya tienes este libro" en los resultados de búsqueda (26-12-2026).
//
// EL CASO REAL QUE LO PROVOCÓ. El 26-12-2026 una cuenta acabó con dos obras
// que son el mismo libro: «Jason» (Mark Knowles, con ISBN) y «Jasón» (sin
// autor y sin ISBN). Nada avisó, y no podía:
//
//   - La deduplicación del alta (src/lib/catalogo-alta.ts) compara por
//     ISBN-13 y, si no lo hay, por `external_identifiers`. Eran dos volúmenes
//     DISTINTOS de Google, así que no chocaban.
//   - El chip "En tu biblioteca" sale de `obrasEnMiBiblioteca`, que compara
//     `work_id`. Un resultado de Google todavía no tiene obra, así que no
//     podía llevarlo NUNCA — y son justo esos los que crean duplicados.
//   - El filtro que quita de los resultados de Google lo que ya está en casa
//     comparaba el título con `trim().toLowerCase()`: «Jason» ≠ «Jasón».
//
// AVISA, NO IMPIDE, y es deliberado: dos libros distintos pueden llamarse
// igual. El aviso dice CUÁL tienes y enlaza a su ficha, y "Añadir" sigue
// estando. Bloquear dejaría sin poder añadir una edición legítima.
//
// ESTO NO TOCA AUTORIZACIÓN (§4.1): los títulos salen de `user_books` leído
// con el cliente del usuario, que RLS ya acota a lo suyo. Ninguna política
// cambia.

export type LibroMio = { workId: string; slug: string | null; titulo: string; autor: string | null };

// Tope por si alguien tiene una biblioteca enorme: son dos columnas por fila,
// pero traerlas todas en cada búsqueda dejaría de ser gratis. Con 500 el
// aviso cubre a cualquiera de la beta (el máximo hoy son 85 libros).
const TOPE = 500;

type Fila = {
  work_id: string;
  works: {
    slug: string | null;
    original_title: string;
    title_es: string | null;
    work_contributors: { role: string; position: number; persons: { name: string } | null }[];
  } | null;
};

/**
 * Los libros de tu biblioteca indexados por título normalizado, para poder
 * decir "ya tienes este" ante un resultado que todavía no es una obra nuestra.
 *
 * Usa `normalizarTitulo` (la SUAVE), no `claveDeTitulo`: la agresiva corta
 * por `": "` y juntaría dos volúmenes de la misma serie, de modo que el aviso
 * saltaría sobre un libro que no tienes.
 */
export async function misLibrosPorTitulo(
  supabase: SupabaseClient,
  userId: string
): Promise<Map<string, LibroMio>> {
  const { data } = await supabase
    .from("user_books")
    .select(
      "work_id, works ( slug, original_title, title_es, work_contributors ( role, position, persons ( name ) ) )"
    )
    .eq("user_id", userId)
    .limit(TOPE)
    .returns<Fila[]>();

  const porTitulo = new Map<string, LibroMio>();
  for (const fila of data ?? []) {
    const obra = fila.works;
    if (!obra) continue;

    const autor =
      (obra.work_contributors ?? [])
        .filter((c) => c.role === "author")
        .sort((a, b) => a.position - b.position)[0]?.persons?.name ?? null;

    const libro: LibroMio = {
      workId: fila.work_id,
      slug: obra.slug,
      titulo: obra.title_es || obra.original_title,
      autor,
    };

    // El título en español y el original, los dos: el catálogo guarda unas
    // obras con uno y otras con el otro, y quien busca escribe el que conoce.
    for (const t of [obra.title_es, obra.original_title]) {
      const clave = t ? normalizarTitulo(t) : "";
      if (clave && !porTitulo.has(clave)) porTitulo.set(clave, libro);
    }
  }
  return porTitulo;
}
