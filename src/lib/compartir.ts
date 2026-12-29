import type { SupabaseClient } from "@supabase/supabase-js";
import { origenPublico } from "@/lib/origen";

// Lo que se manda al compartir un libro (26-12-2026, CLAUDE.md §12).
//
// Vive aquí, y no dentro del componente, porque lo usan tres sitios: el modal
// de compartir de la ficha, el de la vista previa de catálogo y la caja de
// "Enviar a un contacto". Si cada uno compusiera su frase, acabarían
// divergiendo — que es exactamente lo que le pasó a "Me lo apunto"
// (src/components/botones.ts).

/** «"Patria", de Fernando Aramburu — https://libbook.app/libros/…» */
export function mensajeDeLibro({
  titulo,
  autores,
  enlace,
}: {
  titulo: string;
  autores: string[];
  enlace: string;
}): string {
  const autor = autores.length ? `, de ${autores.join(", ")}` : "";
  return `«${titulo}»${autor} — ${enlace}`;
}

type ObraParaCompartir = {
  titulo: string;
  autores: string[];
  enlace: string;
  mensaje: string;
};

/**
 * Los datos para compartir una obra del catálogo, a partir de su id.
 *
 * Lee `works` y `work_contributors`, que son catálogo público
 * (`works_select` es `using (true)`): no mira la biblioteca de nadie ni la
 * sesión, así que no hay nada que autorizar aquí. Devuelve `null` si la obra
 * no existe o está fusionada en otra.
 */
export async function obraParaCompartir(
  supabase: SupabaseClient,
  workId: string
): Promise<ObraParaCompartir | null> {
  const { data } = await supabase
    .from("works")
    .select("id, slug, original_title, title_es, work_contributors ( role, position, persons ( name ) )")
    .eq("id", workId)
    .is("merged_into", null)
    .maybeSingle();

  if (!data) return null;

  type Contribuidor = { role: string; position: number; persons: { name: string } | null };
  const autores = ((data.work_contributors ?? []) as unknown as Contribuidor[])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position)
    .map((c) => c.persons?.name)
    .filter((nombre): nombre is string => Boolean(nombre));

  const titulo = data.title_es || data.original_title;
  const enlace = `${await origenPublico()}/libros/${data.slug || data.id}`;

  return { titulo, autores, enlace, mensaje: mensajeDeLibro({ titulo, autores, enlace }) };
}
