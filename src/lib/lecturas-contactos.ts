import type { SupabaseClient } from "@supabase/supabase-js";

// Lo que leen tus contactos: las obras que más se repiten entre ellos.
//
// PRIVACIDAD (CLAUDE.md §4.9): el recuento se hace SIEMPRE con el cliente del
// usuario, así que RLS ya ha quitado de la consulta los libros que no puede
// ver. No se usa `shared_to_feed`, que es cosa de Actividad: aquí manda la
// visibilidad del libro, la misma que decide si puedes ver su biblioteca al
// entrar en su perfil. Si un contacto tiene su biblioteca privada, sus libros
// sencillamente no cuentan, y eso no se nota ni se dice.

export type LibroDeContactos = {
  workId: string;
  titulo: string;
  autor: string | null;
  anyo: number | null;
  portada: string | null;
  // Cuántos contactos distintos lo han leído o lo están leyendo.
  cuantos: number;
};

type FilaLibro = {
  user_id: string;
  work_id: string;
  works: {
    original_title: string;
    title_es: string | null;
    first_year: number | null;
    work_contributors: { role: string; position: number; persons: { name: string } | null }[];
  } | null;
};

// Ids de la gente a la que sigues, aceptado.
//
// Desde el 31-12-2026 se cuenta A QUIÉN SIGUES y no quién te sigue, y no es
// indiferente: "Lo que leen" es lo que leen los que tú has elegido leer. Si
// contara a tus seguidores, la pantalla se llenaría con los libros de gente a
// la que no sigues.
//
// Quién aparece de verdad sigue decidiéndolo RLS, no esta lista: el recuento
// se hace con el cliente del usuario, así que `can_view` ya ha quitado lo que
// no puede ver (§4.9).
export async function idsDeMisContactos(
  supabase: SupabaseClient,
  userId: string
): Promise<string[]> {
  const { data } = await supabase
    .from("follows")
    .select("followee_id")
    .eq("status", "accepted")
    .eq("follower_id", userId)
    .returns<{ followee_id: string }[]>();

  return Array.from(new Set((data ?? []).map((f) => f.followee_id)));
}

export async function librosMasLeidosPorContactos(
  supabase: SupabaseClient,
  contactos: string[],
  // Nueve, no cinco (28-12-2026): desde que se pintan en rejilla de tres son
  // tres filas justas, y cinco dejaban la última a medias.
  cuantos = 9
): Promise<LibroDeContactos[]> {
  if (contactos.length === 0) return [];

  // "Lo que leen": lo terminado y lo que tienen entre manos. Lo pendiente y la
  // lista de deseos no son lecturas.
  const { data } = await supabase
    .from("user_books")
    .select(
      `user_id, work_id,
       works ( original_title, title_es, first_year,
               work_contributors ( role, position, persons ( name ) ) )`
    )
    .in("user_id", contactos)
    .in("reading_status", ["read", "reading"])
    .returns<FilaLibro[]>();

  // Por obra, cuántas personas distintas. Un contacto que tenga la misma obra
  // dos veces no puede pasar (user_books es una fila por usuario y obra), pero
  // se cuenta por persona de todos modos para que el número signifique
  // siempre lo mismo.
  const porObra = new Map<string, { personas: Set<string>; fila: FilaLibro }>();
  for (const fila of data ?? []) {
    const entrada = porObra.get(fila.work_id);
    if (entrada) entrada.personas.add(fila.user_id);
    else porObra.set(fila.work_id, { personas: new Set([fila.user_id]), fila });
  }

  const ordenadas = [...porObra.entries()]
    .map(([workId, { personas, fila }]) => ({ workId, personas: personas.size, fila }))
    .sort(
      (a, b) =>
        b.personas - a.personas ||
        tituloDe(a.fila).localeCompare(tituloDe(b.fila), "es")
    )
    .slice(0, cuantos);

  return ordenadas.map(({ workId, personas, fila }) => ({
    workId,
    titulo: tituloDe(fila),
    autor: autorDe(fila),
    anyo: fila.works?.first_year ?? null,
    portada: null,
    cuantos: personas,
  }));
}

function tituloDe(fila: FilaLibro): string {
  return fila.works?.title_es || fila.works?.original_title || "Sin título";
}

function autorDe(fila: FilaLibro): string | null {
  const autores = (fila.works?.work_contributors ?? [])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position);
  return autores[0]?.persons?.name ?? null;
}
