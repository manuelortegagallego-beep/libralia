import type { SupabaseClient } from "@supabase/supabase-js";

// Reacciones a los eventos del feed (14-12-2026).
//
// Quién puede reaccionar y quién ve qué lo decide la base (CLAUDE.md §4.13):
// las políticas de reaction_altas/reaction_lecturas vuelven a comprobar que el
// evento está en el feed de quien escribe. Aquí solo se pinta.

// Cada reacción tiene su color, como en el diseño: el pulgar azul, el corazón
// rojo y el libro verde. `fondo` solo se usa cuando la reacción es tuya, para
// que se vea cuál has pulsado sin cambiar de icono.
export const TIPOS_REACCION = [
  { kind: "like", etiqueta: "Me gusta", color: "#3B82F6", fondo: "#EFF6FF" },
  { kind: "love", etiqueta: "Me encanta", color: "#EF4444", fondo: "#FEF2F2" },
  { kind: "also_read", etiqueta: "Yo también lo leí", color: "#10B981", fondo: "#ECFDF5" },
] as const;

export type KindReaccion = (typeof TIPOS_REACCION)[number]["kind"];

export function esKindReaccion(valor: string): valor is KindReaccion {
  return TIPOS_REACCION.some((t) => t.kind === valor);
}

export type Reactor = { userId: string; username: string; nombre: string };

export type ReaccionesEvento = {
  // Por tipo, quién ha reaccionado. Se enseñan los nombres a propósito: ver
  // la decisión del 14-12-2026 en CLAUDE.md §4.13.
  porTipo: Record<KindReaccion, Reactor[]>;
  mia: KindReaccion | null;
};

export function sinReacciones(): ReaccionesEvento {
  return { porTipo: { like: [], love: [], also_read: [] }, mia: null };
}

// La clave con la que se guarda cada evento, igual que la key de React en la
// lista: el id solo no basta porque altas y lecturas son tablas distintas.
export function claveEvento(ev: { kind: "alta" | "lectura"; event_id: string }): string {
  return `${ev.kind}-${ev.event_id}`;
}

type FilaReaccion = {
  fuente: "alta" | "lectura";
  event_id: string;
  kind: KindReaccion;
  reactor_id: string;
  username: string;
  display_name: string | null;
};

// Una sola llamada para toda la pantalla. La RPC es security definer porque
// tiene que devolver el nombre de gente que no es contacto mía; filtra por su
// cuenta los eventos que no puedo ver y los bloqueos (ver la migración).
export async function cargarReacciones(
  supabase: SupabaseClient,
  eventos: { kind: "alta" | "lectura"; event_id: string }[],
  userId: string
): Promise<Map<string, ReaccionesEvento>> {
  const mapa = new Map<string, ReaccionesEvento>();
  if (eventos.length === 0) return mapa;

  const altas = eventos.filter((e) => e.kind === "alta").map((e) => e.event_id);
  const lecturas = eventos.filter((e) => e.kind === "lectura").map((e) => e.event_id);

  const { data } = await supabase.rpc("reacciones_de_eventos", {
    p_altas: altas,
    p_lecturas: lecturas,
  });

  for (const fila of (data ?? []) as FilaReaccion[]) {
    const clave = `${fila.fuente}-${fila.event_id}`;
    let entrada = mapa.get(clave);
    if (!entrada) {
      entrada = sinReacciones();
      mapa.set(clave, entrada);
    }
    entrada.porTipo[fila.kind].push({
      userId: fila.reactor_id,
      username: fila.username,
      nombre: fila.display_name || `@${fila.username}`,
    });
    if (fila.reactor_id === userId) entrada.mia = fila.kind;
  }

  return mapa;
}

// De qué obras ya tiene una fila el usuario: el botón "Me lo apunto" no se
// ofrece sobre algo que ya está en su biblioteca.
export async function obrasEnMiBiblioteca(
  supabase: SupabaseClient,
  workIds: string[],
  userId: string
): Promise<Set<string>> {
  const unicos = [...new Set(workIds)];
  if (unicos.length === 0) return new Set();

  const { data } = await supabase
    .from("user_books")
    .select("work_id")
    .eq("user_id", userId)
    .in("work_id", unicos)
    .returns<{ work_id: string }[]>();

  return new Set((data ?? []).map((f) => f.work_id));
}
