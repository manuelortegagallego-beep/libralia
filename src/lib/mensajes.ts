import type { SupabaseClient } from "@supabase/supabase-js";
import { vinculoEntre, type FilaFollow } from "@/lib/seguir";

// Mensajes directos (20-12-2026). Ver CLAUDE.md §4.20.
//
// Quién puede escribir y quién puede leer lo decide la base, no esto: las
// políticas de `conversations` y `messages` exigen ser uno de los dos, que no
// haya bloqueo y —solo para escribir— que sigáis siendo contactos. Aquí solo
// se lee y se pinta.
//
// POR QUÉ LOS NOMBRES SALEN DE `tarjetas_de_perfil` Y NO DE `profiles`.
// Porque el historial sobrevive a dejar de ser contactos (§4.20), y en cuanto
// dejáis de serlo `profiles_select` ya no deja leer su perfil: la bandeja
// enseñaría "alguien" justo en la conversación que sigue abierta. Esa es
// exactamente la situación para la que se escribió `tarjetas_de_perfil`
// (§4.17), que es `security definer` acotada y ya devuelve nombre y ruta del
// avatar de cualquiera salvo con un bloqueo de por medio. No hace falta
// ninguna función nueva.

export const MAX_MENSAJE = 2000;

export type Mensaje = {
  id: string;
  texto: string;
  mio: boolean;
  creadoEn: string;
  leido: boolean;
};

export type Interlocutor = {
  id: string;
  username: string;
  nombre: string;
  avatarUrl: string | null;
};

export type Conversacion = {
  id: string;
  otro: Interlocutor;
  ultimo: string | null;
  ultimoEsMio: boolean;
  cuando: string;
  sinLeer: number;
};

type FilaConversacion = { id: string; user_a: string; user_b: string; last_message_at: string };
type FilaMensaje = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};
type FilaTarjeta = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

// El par canónico: en `conversations` el uuid menor va siempre en `user_a`
// (lo sujeta un `check`), así que una conversación se busca con una igualdad
// y no con un `or` en los dos sentidos.
export function parOrdenado(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

async function tarjetas(
  supabase: SupabaseClient,
  ids: string[]
): Promise<Map<string, Interlocutor>> {
  const mapa = new Map<string, Interlocutor>();
  if (ids.length === 0) return mapa;

  const { data } = await supabase.rpc("tarjetas_de_perfil", { p_ids: ids });
  for (const t of (data ?? []) as FilaTarjeta[]) {
    mapa.set(t.id, {
      id: t.id,
      username: t.username,
      nombre: t.display_name || `@${t.username}`,
      avatarUrl: t.avatar_url,
    });
  }
  return mapa;
}

// La bandeja: tus conversaciones, la última línea de cada una y cuántos
// mensajes tienes sin leer.
//
// El último mensaje y el recuento se sacan en memoria sobre lo que RLS ya ha
// dejado pasar, que son solo tus conversaciones. PostgREST no sabe hacer un
// `distinct on`, y montar una vista o una rpc para esto sería código y matriz
// pgTAP nuevos por algo que a este volumen no se nota. Si algún día una
// bandeja tiene miles de mensajes, aquí es donde hay que mirar.
export async function cargarBandeja(
  supabase: SupabaseClient,
  userId: string
): Promise<Conversacion[]> {
  const { data: conv } = await supabase
    .from("conversations")
    .select("id, user_a, user_b, last_message_at")
    .order("last_message_at", { ascending: false })
    .returns<FilaConversacion[]>();

  const filas = conv ?? [];
  if (filas.length === 0) return [];

  const otros = filas.map((c) => (c.user_a === userId ? c.user_b : c.user_a));

  const [{ data: msgs }, perfiles] = await Promise.all([
    supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body, created_at, read_at")
      .in(
        "conversation_id",
        filas.map((c) => c.id)
      )
      .order("created_at", { ascending: false })
      .returns<FilaMensaje[]>(),
    tarjetas(supabase, otros),
  ]);

  const ultimoPor = new Map<string, FilaMensaje>();
  const sinLeerPor = new Map<string, number>();
  for (const m of msgs ?? []) {
    // Vienen de la más nueva a la más vieja: la primera de cada una es la
    // última escrita.
    if (!ultimoPor.has(m.conversation_id)) ultimoPor.set(m.conversation_id, m);
    if (m.read_at === null && m.sender_id !== userId) {
      sinLeerPor.set(m.conversation_id, (sinLeerPor.get(m.conversation_id) ?? 0) + 1);
    }
  }

  return filas
    .map((c) => {
      const otroId = c.user_a === userId ? c.user_b : c.user_a;
      const otro = perfiles.get(otroId);
      const ultimo = ultimoPor.get(c.id);
      return {
        id: c.id,
        // Sin tarjeta no se puede pintar la fila: pasa con un bloqueo, y
        // entonces la conversación tampoco debería haber llegado hasta aquí
        // (la política la tapa). Se filtra abajo por si acaso.
        otro: otro ?? null,
        ultimo: ultimo?.body ?? null,
        ultimoEsMio: ultimo?.sender_id === userId,
        cuando: ultimo?.created_at ?? c.last_message_at,
        sinLeer: sinLeerPor.get(c.id) ?? 0,
      };
    })
    .filter((c): c is Conversacion => c.otro !== null);
}

// Una conversación: la otra persona, los mensajes y si todavía se puede
// escribir.
//
// `find_user_by_username` es la misma función `security definer` que usa el
// buscador de contactos: sirve para cualquiera que no te haya bloqueado, así
// que también para alguien que dejó de ser contacto tuyo.
export async function cargarConversacion(
  supabase: SupabaseClient,
  userId: string,
  username: string
): Promise<{
  otro: Interlocutor;
  conversacionId: string | null;
  mensajes: Mensaje[];
  puedoEscribir: boolean;
} | null> {
  const { data: encontrado } = await supabase.rpc("find_user_by_username", {
    p_username: username,
  });
  const perfil = (encontrado as FilaTarjeta[] | null)?.[0];
  if (!perfil) return null;

  const otro: Interlocutor = {
    id: perfil.id,
    username: perfil.username,
    nombre: perfil.display_name || `@${perfil.username}`,
    avatarUrl: perfil.avatar_url,
  };

  const [a, b] = parOrdenado(userId, otro.id);

  // Escribir exige seguimiento MUTUO desde el 31-12-2026
  // (`private.nos_seguimos`, §4.20), así que hay que mirar las dos filas y no
  // una. Esto solo decide qué se pinta: la autorización la hace la política
  // `messages_insert`, que lo vuelve a comprobar (§4.1).
  //
  // El historial NO depende de esto: dejar de seguiros deja la conversación
  // en pie y solo impide escribir, que es la primera de las cuatro reglas de
  // §4.20. Por eso los mensajes se leen igual abajo.
  const [{ data: conv }, { data: vinculo }] = await Promise.all([
    supabase
      .from("conversations")
      .select("id")
      .eq("user_a", a)
      .eq("user_b", b)
      .maybeSingle<{ id: string }>(),
    supabase
      .from("follows")
      .select("follower_id, followee_id, status")
      .or(
        `and(follower_id.eq.${userId},followee_id.eq.${otro.id}),and(follower_id.eq.${otro.id},followee_id.eq.${userId})`
      )
      .returns<FilaFollow[]>(),
  ]);

  let mensajes: Mensaje[] = [];
  if (conv) {
    const { data } = await supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body, created_at, read_at")
      .eq("conversation_id", conv.id)
      .order("created_at", { ascending: true })
      .returns<FilaMensaje[]>();

    mensajes = (data ?? []).map((m) => ({
      id: m.id,
      texto: m.body,
      mio: m.sender_id === userId,
      creadoEn: m.created_at,
      leido: m.read_at !== null,
    }));
  }

  return {
    otro,
    conversacionId: conv?.id ?? null,
    mensajes,
    puedoEscribir: vinculoEntre(vinculo ?? [], userId, otro.id) === "mutuo",
  };
}
