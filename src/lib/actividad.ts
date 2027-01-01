import type { SupabaseClient } from "@supabase/supabase-js";

// Lo compartido entre /actividad y el resumen de la portada. Las vistas
// feed_altas/feed_lecturas son security_invoker: se consultan siempre con el
// cliente del usuario, nunca con service_role (CLAUDE.md §4.1 y §4.7).

export type Alta = {
  event_id: string;
  actor_username: string;
  actor_display_name: string;
  work_id: string;
  titulo: string;
  reading_status: "to_read" | "reading" | "read" | "abandoned";
  ownership: "not_owned" | "owned" | "borrowed";
  event_at: string;
};

export type Lectura = {
  event_id: string;
  actor_username: string;
  actor_display_name: string;
  work_id: string;
  titulo: string;
  outcome: "reading" | "finished" | "abandoned";
  rating: number | null;
  review: string | null;
  contains_spoilers: boolean;
  event_at: string;
};

export type Evento = ({ kind: "alta" } & Alta) | ({ kind: "lectura" } & Lectura);

const CAMPOS_ALTA =
  "event_id, actor_username, actor_display_name, work_id, titulo, reading_status, ownership, event_at";
const CAMPOS_LECTURA =
  "event_id, actor_username, actor_display_name, work_id, titulo, outcome, rating, review, contains_spoilers, event_at";

// `fuente` elige la pestaña (31-12-2026): "siguiendo" es el feed de siempre y
// "descubrir" es lo PÚBLICO y reciente de quien no sigues.
//
// Las cuatro vistas son `security_invoker = true`, así que la RLS de
// `user_books`/`reading_sessions` sigue decidiendo qué filas pasan y la matriz
// de permisos no se mueve (§4.8). Las de descubrir son gemelas de las del feed
// con una condición cambiada: `visibility = 'public'` en vez de seguimiento, y
// fuera lo de quien ya sigues, que está en la otra pestaña.
export type FuenteFeed = "siguiendo" | "descubrir";

export async function cargarEventos(
  supabase: SupabaseClient,
  limite: number,
  fuente: FuenteFeed = "siguiendo"
): Promise<Evento[]> {
  const vistaAltas = fuente === "descubrir" ? "descubrir_altas" : "feed_altas";
  const vistaLecturas = fuente === "descubrir" ? "descubrir_lecturas" : "feed_lecturas";
  const [{ data: altas }, { data: lecturas }] = await Promise.all([
    supabase
      .from(vistaAltas)
      .select(CAMPOS_ALTA)
      .order("event_at", { ascending: false })
      .limit(limite)
      .returns<Alta[]>(),
    supabase
      .from(vistaLecturas)
      .select(CAMPOS_LECTURA)
      .order("event_at", { ascending: false })
      .limit(limite)
      .returns<Lectura[]>(),
  ]);

  // Se piden `limite` de cada tipo y se recorta después de mezclar: si no, una
  // racha de altas podría dejar fuera lecturas más recientes.
  return [
    ...(altas ?? []).map((a): Evento => ({ kind: "alta", ...a })),
    ...(lecturas ?? []).map((l): Evento => ({ kind: "lectura", ...l })),
  ]
    .sort((a, b) => b.event_at.localeCompare(a.event_at))
    .slice(0, limite);
}

// Un evento suelto, para la pantalla de su hilo.
//
// La autorización no hace falta escribirla: feed_altas/feed_lecturas son
// security_invoker, así que preguntar por un event_id que no está en TU feed
// devuelve cero filas igual que si no existiera. Es la misma condición que
// vuelven a comprobar las políticas de comentarios al escribir, sin una
// función nueva ni una matriz de permisos nueva que mantener.
//
// Devuelve null también cuando el evento es tuyo: el feed solo enseña lo de
// los demás (CLAUDE.md §4.9), y para lo tuyo el sitio es la ficha de tu libro.
export async function cargarEvento(
  supabase: SupabaseClient,
  fuente: "alta" | "lectura",
  eventId: string
): Promise<Evento | null> {
  if (fuente === "alta") {
    const { data } = await supabase
      .from("feed_altas")
      .select(CAMPOS_ALTA)
      .eq("event_id", eventId)
      .maybeSingle<Alta>();
    return data ? { kind: "alta", ...data } : null;
  }

  const { data } = await supabase
    .from("feed_lecturas")
    .select(CAMPOS_LECTURA)
    .eq("event_id", eventId)
    .maybeSingle<Lectura>();
  return data ? { kind: "lectura", ...data } : null;
}

// Las vistas del feed no llevan portada: se pide aparte, con el cliente del
// usuario, y solo de los libros que ya ha dejado pasar RLS. Así no hay que
// tocar las vistas ni su matriz de permisos.
export async function buscarPortadas(
  supabase: SupabaseClient,
  workIds: string[]
): Promise<Map<string, string>> {
  const unicos = [...new Set(workIds)];
  if (unicos.length === 0) return new Map();

  const { data } = await supabase
    .from("editions")
    .select("work_id, cover_url")
    .in("work_id", unicos)
    .not("cover_url", "is", null)
    .returns<{ work_id: string; cover_url: string }[]>();

  const portadas = new Map<string, string>();
  for (const fila of data ?? []) {
    if (!portadas.has(fila.work_id)) portadas.set(fila.work_id, fila.cover_url);
  }
  return portadas;
}

// El autor, por lo mismo y de la misma manera (18-12-2026): las tarjetas de
// Actividad enseñaban título sin autor, y al igualar todos los listados de
// libros esa línea tenía que estar. Se pide a work_contributors con el cliente
// del usuario y solo de las obras que RLS ya ha dejado pasar, para no tocar
// las vistas ni su matriz de permisos.
export async function buscarAutores(
  supabase: SupabaseClient,
  workIds: string[]
): Promise<Map<string, string>> {
  const unicos = [...new Set(workIds)];
  if (unicos.length === 0) return new Map();

  const { data } = await supabase
    .from("work_contributors")
    .select("work_id, position, persons ( name )")
    .in("work_id", unicos)
    .eq("role", "author")
    .order("position", { ascending: true })
    .returns<{ work_id: string; position: number; persons: { name: string } | null }[]>();

  const autores = new Map<string, string>();
  for (const fila of data ?? []) {
    // El primero por posición: el orden lo pone la consulta.
    if (!autores.has(fila.work_id) && fila.persons?.name) {
      autores.set(fila.work_id, fila.persons.name);
    }
  }
  return autores;
}

// Y el slug, que es el enlace legible de la ficha (29-12-2026, §12).
//
// Las vistas del feed dan `work_id` y nada más, igual que con la portada y el
// autor: se pide aparte, con el cliente del usuario y solo de las obras que
// RLS ya ha dejado pasar, para no tocar las vistas ni su matriz de permisos.
// `works` es catálogo y lo lee cualquiera (`works_select using (true)`).
//
// Existe para que Actividad enlace ya al enlace bonito en vez de al uuid: sin
// esto, cada clic en una tarjeta pagaría la redirección de la ficha, y la app
// está en `lhr1` precisamente para no regalar viajes (§2).
export async function buscarSlugs(
  supabase: SupabaseClient,
  workIds: string[]
): Promise<Map<string, string>> {
  const unicos = [...new Set(workIds)];
  if (unicos.length === 0) return new Map();

  const { data } = await supabase
    .from("works")
    .select("id, slug")
    .in("id", unicos)
    .returns<{ id: string; slug: string | null }[]>();

  const slugs = new Map<string, string>();
  for (const fila of data ?? []) {
    // Las altas manuales sin verificar no tienen slug: esas se quedan fuera
    // del mapa y su enlace sigue siendo el uuid.
    if (fila.slug) slugs.set(fila.id, fila.slug);
  }
  return slugs;
}

// Las vistas del feed tampoco llevan la foto del contacto, por lo mismo que
// no llevan portada: se pide aparte a profiles, con el cliente del usuario y
// solo de los actores que RLS ya ha dejado pasar. Devuelve rutas del bucket;
// firmarlas es cosa de quien las pinta.
export async function buscarFotosDeActores(
  supabase: SupabaseClient,
  usernames: string[]
): Promise<Map<string, string>> {
  const unicos = [...new Set(usernames)];
  if (unicos.length === 0) return new Map();

  const { data } = await supabase
    .from("profiles")
    .select("username, avatar_url")
    .in("username", unicos)
    .not("avatar_url", "is", null)
    .returns<{ username: string; avatar_url: string }[]>();

  return new Map((data ?? []).map((f) => [f.username, f.avatar_url]));
}

export function inicial(nombre: string): string {
  const limpio = nombre.replace(/^@/, "").trim();
  return limpio ? limpio[0].toUpperCase() : "?";
}

// Fecha corta y en español, sin librerías: lo reciente en relativo y lo viejo
// con su día, que es lo que de verdad orienta.
export function hace(iso: string): string {
  const minutos = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutos < 1) return "ahora";
  if (minutos < 60) return `hace ${minutos} min`;

  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;

  const dias = Math.floor(horas / 24);
  if (dias === 1) return "ayer";
  if (dias < 7) return `hace ${dias} días`;

  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

// El nombre del contacto ya va en su propia línea, así que la frase empieza
// por el verbo y en pasado, como en el diseño ("Terminó de leer").
export function describir(ev: Evento): string {
  if (ev.kind === "alta") {
    if (ev.reading_status === "to_read") {
      return ev.ownership === "owned" ? "Lo tiene pendiente" : "Quiere leer";
    }
    if (ev.reading_status === "reading") return "Añadió a su biblioteca";
    if (ev.reading_status === "read") return "Añadió a su biblioteca (ya leído)";
    return "Añadió a su biblioteca (abandonado)";
  }
  if (ev.outcome === "reading") return "Empezó a leer";
  if (ev.outcome === "finished") return "Terminó de leer";
  return "Abandonó";
}
