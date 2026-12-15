import type { SupabaseClient } from "@supabase/supabase-js";
import type { KindReaccion } from "@/lib/reacciones";

// Notificaciones (14-12-2026, CLAUDE.md §4.15).
//
// La fila solo guarda referencias: quién, de qué tipo y sobre qué obra. El
// texto se compone aquí leyendo con RLS, así que si el actor te ha bloqueado
// o su perfil ha dejado de ser visible, su nombre no se puede leer y la
// notificación se enseña sin él en vez de filtrar datos que ya no te tocan.

export type KindNotificacion =
  | "contact_request"
  | "contact_accepted"
  | "reaction_alta"
  | "reaction_lectura"
  | "comment_alta"
  | "comment_lectura"
  | "apuntado";

type Actor = { username: string; display_name: string | null; avatar_url: string | null };
type Obra = { id: string; original_title: string; title_es: string | null };

export type Notificacion = {
  id: string;
  kind: KindNotificacion;
  created_at: string;
  read_at: string | null;
  actor: Actor | null;
  work: Obra | null;
  // Qué reacción la provocó. Null en las que no son de reacción, y también
  // en las anteriores al 14-12-2026, que se guardaron sin este dato.
  reaction_kind: KindReaccion | null;
};

export async function cargarNotificaciones(
  supabase: SupabaseClient,
  userId: string,
  limite = 50
): Promise<Notificacion[]> {
  const { data } = await supabase
    .from("notifications")
    .select(
      `id, kind, created_at, read_at, reaction_kind,
       actor:profiles!notifications_actor_id_fkey ( username, display_name, avatar_url ),
       work:works ( id, original_title, title_es )`
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limite);

  return ((data ?? []) as unknown as Notificacion[]).map((n) => ({
    ...n,
    // PostgREST devuelve el join como objeto o como lista de uno según el
    // caso; se normaliza aquí para que la tarjeta no tenga que saberlo.
    actor: Array.isArray(n.actor) ? (n.actor[0] ?? null) : n.actor,
    work: Array.isArray(n.work) ? (n.work[0] ?? null) : n.work,
  }));
}

export function tituloObra(work: Obra | null): string {
  if (!work) return "un libro";
  return work.title_es || work.original_title;
}

export function nombreActor(actor: Actor | null): string {
  if (!actor) return "Alguien";
  return actor.display_name || `@${actor.username}`;
}

// Qué dice el aviso según la reacción, en vez del genérico "ha reaccionado":
// saber si le ha gustado, le ha encantado o lo ha leído él también es justo
// lo que hace que merezca la pena abrir la pestaña.
const FRASE_REACCION: Record<KindReaccion, (titulo: string) => string> = {
  like: (t) => `También le gusta «${t}»`,
  love: (t) => `También le encanta «${t}»`,
  also_read: (t) => `También ha leído «${t}»`,
};

// La frase empieza por el verbo: el nombre del actor va delante, en su propia
// línea, igual que en las tarjetas de Actividad. Por eso aquí no se repite:
// la fila entera se lee "Maripaz · También le gusta «Los renglones torcidos»".
export function describeNotificacion(n: Notificacion): string {
  switch (n.kind) {
    case "contact_request":
      return "Te ha enviado una solicitud de contacto";
    case "contact_accepted":
      return "Ha aceptado tu solicitud de contacto";
    case "reaction_alta":
    case "reaction_lectura": {
      const titulo = tituloObra(n.work);
      if (n.reaction_kind) return FRASE_REACCION[n.reaction_kind](titulo);
      // Avisos de antes del 14-12-2026, guardados sin el tipo de reacción.
      return n.kind === "reaction_alta"
        ? `Ha reaccionado a «${titulo}», de tu biblioteca`
        : `Ha reaccionado a tu lectura de «${titulo}»`;
    }
    // El mismo texto para los dos: una notificación de comentario le llega al
    // dueño del evento y también a quien ya había comentado ahí, y "ha
    // comentado en" es cierto para los dos. Decir "tu lectura" sería mentira
    // para el segundo.
    case "comment_alta":
    case "comment_lectura":
      return `Ha comentado en «${tituloObra(n.work)}»`;
    case "apuntado":
      return `Se ha apuntado «${tituloObra(n.work)}» desde tu actividad`;
  }
}

// A dónde lleva pulsarla: al perfil de quien la provoca si va de contactos, y
// al libro si va de un libro.
export function enlaceNotificacion(n: Notificacion): string | null {
  if (n.kind === "contact_request" || n.kind === "contact_accepted") {
    return n.actor ? `/perfil/${n.actor.username}` : null;
  }
  return n.work ? `/libros/${n.work.id}` : null;
}
