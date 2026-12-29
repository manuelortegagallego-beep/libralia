import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarAutores, buscarPortadas } from "./actividad";

// Libros de la semana (18-12-2026): las 5 obras que más gente terminó la
// semana natural anterior, con su recuento.
//
// El número lo da `public.libros_de_la_semana()`, que es security definer
// porque con el cliente del usuario NO SE PUEDE contar: RLS solo le deja ver
// lo suyo y lo de sus contactos (CLAUDE.md §4.1). La función no devuelve
// identidades, solo `work_id` y un entero; el título, la portada y el autor
// se piden aquí a `works`/`editions`/`work_contributors`, que son catálogo y
// los lee cualquiera. Así la excepción a RLS se queda en lo mínimo: el
// recuento, y nada más.

export type LibroDeLaSemana = {
  workId: string;
  slug: string | null;
  titulo: string;
  autor: string | null;
  portada: string | null;
  lecturas: number;
};

type Fila = { work_id: string; lecturas: number };

export async function librosDeLaSemana(
  supabase: SupabaseClient
): Promise<LibroDeLaSemana[]> {
  // `rpc` no está tipado contra el esquema, así que el tipo lo pone aquí
  // quien sabe lo que devuelve la función.
  const { data } = await supabase.rpc("libros_de_la_semana");
  const filas = (data ?? []) as Fila[];
  if (filas.length === 0) return [];

  const ids = filas.map((f) => f.work_id);
  const [{ data: obras }, portadas, autores] = await Promise.all([
    supabase
      .from("works")
      .select("id, slug, original_title, title_es")
      .in("id", ids)
      .returns<{ id: string; slug: string | null; original_title: string; title_es: string | null }[]>(),
    buscarPortadas(supabase, ids),
    buscarAutores(supabase, ids),
  ]);

  const titulos = new Map(
    (obras ?? []).map((o) => [o.id, o.title_es || o.original_title])
  );
  const slugs = new Map((obras ?? []).map((o) => [o.id, o.slug]));

  // Se respeta el orden que puso la función (más leídos primero) y se cae
  // una obra solo si el catálogo no la encuentra, que no debería pasar.
  return filas
    .filter((f) => titulos.has(f.work_id))
    .map((f) => ({
      workId: f.work_id,
      slug: slugs.get(f.work_id) ?? null,
      titulo: titulos.get(f.work_id) as string,
      autor: autores.get(f.work_id) ?? null,
      portada: portadas.get(f.work_id) ?? null,
      lecturas: f.lecturas,
    }));
}

export function cuantosLoLeyeron(n: number): string {
  return n === 1 ? "1 persona lo terminó" : `${n} personas lo terminaron`;
}
