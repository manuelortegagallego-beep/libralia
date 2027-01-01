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
  | "apuntado"
  | "mensaje"
  // 01-01-2027, §4.24. El valor existe en el enum de la base desde la
  // migración del seguimiento, y faltaba aquí: como el `switch` de
  // `describeNotificacion` es exhaustivo SOBRE ESTE TIPO, no tenerlo no daba
  // un error de compilación, daba una fila que nadie sabía describir —y con
  // ella se caía la lista entera de notificaciones—. Lo cazó `smoke53`, que
  // no veía llegar un aviso de mensaje que sí estaba en la base.
  | "seguidor";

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
  // En qué evento se comentó, para poder llevar al hilo. Solo lo llevan los
  // avisos de comentario, y se queda a null si el evento se borró después
  // (on delete set null): entonces el aviso se sigue leyendo, sin enlace.
  alta_id: string | null;
  lectura_id: string | null;
};

// De dónde cuelga el hilo de un aviso de comentario, o null si no es de
// comentario o el evento ya no existe.
export function eventoDeNotificacion(
  n: Notificacion
): { fuente: "alta" | "lectura"; id: string } | null {
  if (n.kind === "comment_alta" && n.alta_id) return { fuente: "alta", id: n.alta_id };
  if (n.kind === "comment_lectura" && n.lectura_id) {
    return { fuente: "lectura", id: n.lectura_id };
  }
  return null;
}

export async function cargarNotificaciones(
  supabase: SupabaseClient,
  userId: string,
  limite = 50
): Promise<Notificacion[]> {
  const { data } = await supabase
    .from("notifications")
    .select(
      `id, kind, created_at, read_at, reaction_kind, alta_id, lectura_id, actor_id,
       actor:profiles!notifications_actor_id_fkey ( username, display_name, avatar_url ),
       work:works ( id, original_title, title_es )`
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limite);

  const filas = ((data ?? []) as unknown as (Notificacion & { actor_id: string })[]).map((n) => ({
    ...n,
    // PostgREST devuelve el join como objeto o como lista de uno según el
    // caso; se normaliza aquí para que la tarjeta no tenga que saberlo.
    actor: Array.isArray(n.actor) ? (n.actor[0] ?? null) : n.actor,
    work: Array.isArray(n.work) ? (n.work[0] ?? null) : n.work,
  }));

  // El join a `profiles` se queda corto a propósito: `profiles_select` solo
  // deja leer el perfil de tus contactos, así que quien comentó en el evento
  // de un tercero llegaba aquí sin nombre y el aviso decía "Alguien". Para
  // esos se pide la tarjeta de presentación, que es `security definer` y
  // devuelve solo nombre, usuario y foto (y nunca con un bloqueo de por
  // medio). Sin esto no se puede enlazar el nombre: hace falta su @usuario.
  const anonimos = [...new Set(filas.filter((n) => !n.actor).map((n) => n.actor_id))];
  if (anonimos.length > 0) {
    const { data: tarjetas } = await supabase.rpc("tarjetas_de_perfil", { p_ids: anonimos });
    const porId = new Map<string, Actor>(
      ((tarjetas ?? []) as (Actor & { id: string })[]).map((t) => [
        t.id,
        { username: t.username, display_name: t.display_name, avatar_url: t.avatar_url },
      ])
    );
    for (const fila of filas) {
      if (!fila.actor) fila.actor = porId.get(fila.actor_id) ?? null;
    }
  }

  return filas;
}

export function tituloObra(work: Obra | null): string {
  if (!work) return "un libro";
  return work.title_es || work.original_title;
}

export function nombreActor(actor: Actor | null): string {
  if (!actor) return "Alguien";
  return actor.display_name || `@${actor.username}`;
}

// La frase lleva el nombre dentro, no encima: una notificación se lee de un
// vistazo y "A Maripaz también le gusta «X»." se entiende sola, mientras que
// un nombre suelto arriba obliga a juntar dos líneas. Por eso se devuelve
// partida en tres: lo que va antes del nombre, el nombre y lo que va después.
// La tarjeta pinta el nombre en negrita y el resto en gris.
export type FraseNotificacion = { antes: string; nombre: string; despues: string };

// Qué dice el aviso según la reacción, en vez del genérico "ha reaccionado":
// saber si le ha gustado, le ha encantado o lo ha leído él también es justo
// lo que hace que merezca la pena abrir la pestaña.
const FRASE_REACCION: Record<KindReaccion, (titulo: string) => Omit<FraseNotificacion, "nombre">> =
  {
    like: (t) => ({ antes: "A ", despues: ` también le gusta «${t}».` }),
    love: (t) => ({ antes: "A ", despues: ` también le encanta «${t}».` }),
    also_read: (t) => ({ antes: "", despues: ` también ha leído «${t}».` }),
  };

export function describeNotificacion(n: Notificacion): FraseNotificacion {
  const nombre = nombreActor(n.actor);
  switch (n.kind) {
    // Los dos primeros solo salen con el perfil propio en privado: con uno
    // público el seguimiento se acepta al insertarlo y no hay nada que pedir
    // (§4.24). El enum no se renombró, por lo mismo que no se renombró
    // `contacts`: no se ve y tocarlo cuesta media base de datos.
    case "contact_request":
      return { antes: "", nombre, despues: " te ha pedido seguirte." };
    case "contact_accepted":
      return { antes: "", nombre, despues: " ha aceptado tu solicitud para seguirle." };
    // Y este es el caso corriente desde que el perfil nace público: no pide
    // respuesta, así que va con las interacciones y no con las solicitudes.
    case "seguidor":
      return { antes: "", nombre, despues: " ha empezado a seguirte." };
    case "reaction_alta":
    case "reaction_lectura": {
      const titulo = tituloObra(n.work);
      if (n.reaction_kind) return { ...FRASE_REACCION[n.reaction_kind](titulo), nombre };
      // Avisos de antes del 14-12-2026, guardados sin el tipo de reacción.
      return {
        antes: "",
        nombre,
        despues:
          n.kind === "reaction_alta"
            ? ` ha reaccionado a «${titulo}», de tu biblioteca.`
            : ` ha reaccionado a tu lectura de «${titulo}».`,
      };
    }
    // El mismo texto para los dos: una notificación de comentario le llega al
    // dueño del evento y también a quien ya había comentado ahí, y "ha
    // comentado en" es cierto para los dos. Decir "tu lectura" sería mentira
    // para el segundo.
    case "comment_alta":
    case "comment_lectura":
      return { antes: "", nombre, despues: ` ha comentado en «${tituloObra(n.work)}».` };
    case "apuntado":
      return {
        antes: "",
        nombre,
        despues: ` se ha apuntado «${tituloObra(n.work)}» desde tu actividad.`,
      };
    // Sin obra y sin texto: la notificación no copia contenido (§4.9), así
    // que dice quién te ha escrito y el mensaje se lee en su sitio. Y uno
    // solo por persona, aunque te escriba diez veces: el índice único sin
    // obra agrupa por (destinatario, remitente, tipo).
    case "mensaje":
      return { antes: "", nombre, despues: " te ha escrito un mensaje." };
  }
}

// Las notificaciones van en dos grupos, como en el diseño: lo que pasa
// alrededor de tus libros y las solicitudes de contacto, que son otra cosa y
// piden una respuesta.
export function esSolicitud(n: Notificacion): boolean {
  return n.kind === "contact_request" || n.kind === "contact_accepted";
}

// A dónde lleva pulsarla: al perfil de quien la provoca si va de contactos, al
// hilo si alguien ha comentado, y al libro en lo demás.
//
// El hilo hace falta porque un comentario avisa a dos clases de persona: al
// dueño del evento, que lo tiene en la ficha de su libro, y a quien ya había
// comentado ahí, que lo tiene en el muro de otro y en su biblioteca no está.
// El segundo caso se quedaba sin sitio al que ir. La pantalla del hilo sirve a
// los dos: si el evento resulta ser tuyo, te manda a tu ficha.
export function enlaceNotificacion(n: Notificacion): string | null {
  if (n.kind === "contact_request" || n.kind === "contact_accepted") {
    return n.actor ? `/perfil/${n.actor.username}` : null;
  }
  // Entre dos personas solo hay una conversación, así que con el actor basta
  // para llegar a ella: no hizo falta guardar su id en la notificación.
  if (n.kind === "mensaje") {
    return n.actor ? `/mensajes/${n.actor.username}` : null;
  }
  const evento = eventoDeNotificacion(n);
  if (evento) return `/actividad/${evento.fuente}/${evento.id}`;
  return n.work ? `/libros/${n.work.id}` : null;
}
