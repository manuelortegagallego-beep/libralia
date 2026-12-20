import type { SupabaseClient } from "@supabase/supabase-js";

// Comentarios en los eventos de Actividad (15-12-2026).
//
// Quién escribe y quién lee lo decide la base (CLAUDE.md §4.16): las políticas
// de comment_altas/comment_lecturas vuelven a comprobar que el evento está en
// el feed de quien escribe, y comentarios_de_eventos solo devuelve los de
// eventos que quien pregunta puede ver. Aquí solo se pinta.

export const MAX_COMENTARIO = 240;

export type Comentario = {
  id: string;
  // A qué comentario responde, o null si es de primer nivel. Un solo nivel:
  // la base rechaza colgar una respuesta de otra respuesta
  // (20261231000000_respuestas_comentarios.sql).
  padreId: string | null;
  // De qué tabla sale, porque son dos. Hace falta para borrarlo: la ficha de
  // un libro mezcla los comentarios del alta con los de la lectura.
  fuente: "alta" | "lectura";
  texto: string;
  spoiler: boolean;
  creadoEn: string;
  autorId: string;
  username: string;
  nombre: string;
};

type FilaComentario = {
  fuente: "alta" | "lectura";
  event_id: string;
  comment_id: string;
  parent_id: string | null;
  body: string;
  spoiler: boolean;
  created_at: string;
  author_id: string;
  username: string;
  display_name: string | null;
};

// Una sola llamada para toda la pantalla, como con las reacciones. La RPC es
// security definer porque devuelve el nombre de gente que no es contacto mía
// (decisión expresa del 15-12-2026); filtra por su cuenta los eventos que no
// puedo ver y los bloqueos.
export async function cargarComentarios(
  supabase: SupabaseClient,
  eventos: { kind: "alta" | "lectura"; event_id: string }[]
): Promise<Map<string, Comentario[]>> {
  const mapa = new Map<string, Comentario[]>();
  if (eventos.length === 0) return mapa;

  const altas = eventos.filter((e) => e.kind === "alta").map((e) => e.event_id);
  const lecturas = eventos.filter((e) => e.kind === "lectura").map((e) => e.event_id);

  const { data } = await supabase.rpc("comentarios_de_eventos", {
    p_altas: altas,
    p_lecturas: lecturas,
  });

  for (const fila of (data ?? []) as FilaComentario[]) {
    const clave = `${fila.fuente}-${fila.event_id}`;
    const lista = mapa.get(clave) ?? [];
    lista.push({
      id: fila.comment_id,
      padreId: fila.parent_id,
      fuente: fila.fuente,
      texto: fila.body,
      spoiler: fila.spoiler,
      creadoEn: fila.created_at,
      autorId: fila.author_id,
      username: fila.username,
      nombre: fila.display_name || `@${fila.username}`,
    });
    mapa.set(clave, lista);
  }

  // Del más antiguo al más nuevo: una conversación se lee en orden.
  for (const lista of mapa.values()) {
    lista.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  }

  // Una respuesta sin su pregunta no se enseña.
  //
  // `comentarios_de_eventos` filtra por bloqueo desde el 15-12-2026, así que
  // si tienes bloqueado al autor de un comentario, ese comentario no llega —
  // pero sus respuestas, escritas por gente que no has bloqueado, sí. Se
  // quedarían colgando de nada.
  //
  // Se resuelve aquí y no en SQL a propósito: esto NO es autorización. Lo que
  // el bloqueo tiene que tapar ya lo tapa la base; esto es solo no pintar una
  // respuesta a algo que no se ve.
  for (const [clave, lista] of mapa) {
    const presentes = new Set(lista.map((c) => c.id));
    mapa.set(
      clave,
      lista.filter((c) => c.padreId === null || presentes.has(c.padreId))
    );
  }

  return mapa;
}
