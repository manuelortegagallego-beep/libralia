import type { SupabaseClient } from "@supabase/supabase-js";

// Qué relación tienes con otra persona, ahora que el vínculo es DIRECCIONAL.
//
// Hasta el 31-12-2026 esto tenía cuatro estados y era simétrico
// (`ninguno | enviada | recibida | contacto`), porque `contacts` guardaba UNA
// fila para los dos. Con `follows` hay una fila por sentido, así que hacen
// falta cinco y hay que distinguir "le sigo" de "me sigue": son cosas
// distintas y ofrecen botones distintos.
//
// Son los mismos cinco que devuelve `public.buscar_personas` en su columna
// `vinculo` (§4.23), y eso es a propósito: el directorio y la búsqueda exacta
// tienen que hablar el mismo idioma o acabarían pintando botones distintos
// para el mismo estado.
export type Vinculo =
  | "ninguno"     // ni le sigues ni te sigue
  | "pendiente"   // le has pedido seguirle y su perfil es privado
  | "sigo"        // le sigues, aceptado
  | "me_sigue"    // te sigue, pero tú a él no
  | "me_pide"     // te ha pedido seguirte y tu perfil es privado
  | "mutuo";      // los dos, aceptado

// OJO: `public.buscar_personas` devuelve CINCO de estos seis, no los seis.
// En su `case` no está `me_pide`: quien te ha pedido seguirte sale allí como
// 'ninguno'. No miente —tú no le sigues— y el botón correcto sigue siendo
// "Seguir"; atender la petición se hace en su perfil y en la pestaña
// "Solicitudes", que es donde hay sitio para "Aceptar" y "Rechazar".

export type FilaFollow = { follower_id: string; followee_id: string; status: string };

// Puro: de las filas de `follows` que ya tengas en la mano, el vínculo con
// una persona. Lo exporta para que Personas, que ya las ha traído todas de
// una vez, no tenga que volver a consultar una por una.
export function vinculoEntre(filas: FilaFollow[], myId: string, otherId: string): Vinculo {
  const mia = filas.find((f) => f.follower_id === myId && f.followee_id === otherId);
  const suya = filas.find((f) => f.follower_id === otherId && f.followee_id === myId);
  const leSigo = mia?.status === "accepted";
  const meSigue = suya?.status === "accepted";
  if (leSigo && meSigue) return "mutuo";
  if (leSigo) return "sigo";
  if (mia) return "pendiente"; // existe pero no aceptada: se la he pedido
  if (meSigue) return "me_sigue";
  if (suya) return "me_pide"; // existe pero no aceptada: me la ha pedido él
  return "ninguno";
}

// Se lee CON EL CLIENTE DEL USUARIO, no con una función `security definer`:
// `follows_select` ya deja ver las filas en las que eres el que sigue o el
// seguido, que son exactamente estas dos. No hace falta ninguna excepción a
// RLS y por tanto no se abre nada.
export async function vinculoCon(
  supabase: SupabaseClient,
  myId: string,
  otherId: string
): Promise<Vinculo> {
  const { data } = await supabase
    .from("follows")
    .select("follower_id, followee_id, status")
    .or(
      `and(follower_id.eq.${myId},followee_id.eq.${otherId}),and(follower_id.eq.${otherId},followee_id.eq.${myId})`
    );
  return vinculoEntre((data ?? []) as FilaFollow[], myId, otherId);
}

// En lote, para una lista: una consulta por fila sería N+1 justo en las
// pantallas con más filas. Mismo motivo que `tarjetas_de_perfil` (§4.17).
export async function vinculosCon(
  supabase: SupabaseClient,
  myId: string,
  otherIds: string[]
): Promise<Map<string, Vinculo>> {
  const mapa = new Map<string, Vinculo>();
  if (otherIds.length === 0) return mapa;
  const { data } = await supabase
    .from("follows")
    .select("follower_id, followee_id, status")
    .or(`follower_id.eq.${myId},followee_id.eq.${myId}`);
  const filas = (data ?? []) as FilaFollow[];
  for (const id of otherIds) {
    mapa.set(
      id,
      vinculoEntre(
        filas.filter(
          (f) =>
            (f.follower_id === myId && f.followee_id === id) ||
            (f.follower_id === id && f.followee_id === myId)
        ),
        myId,
        id
      )
    );
  }
  return mapa;
}

// Qué dice el botón. Vive aquí y no en cada pantalla porque son seis las que
// lo pintan, y ya pasó con "Me lo apunto" que la misma acción acabara
// escrita de dos maneras distintas (§12, 17-12-2026).
export function etiquetaDeSeguir(vinculo: Vinculo): string {
  switch (vinculo) {
    case "mutuo":
    case "sigo":
      return "Siguiendo";
    case "pendiente":
      return "Solicitado";
    case "me_sigue":
      return "Seguir también";
    default:
      return "Seguir";
  }
}

// ¿El botón deshace (deja de seguir) o hace (sigue)? "Solicitado" deshace
// también: cancelar una solicitud es borrar tu propia fila pendiente.
export function sigueYa(vinculo: Vinculo): boolean {
  return vinculo === "sigo" || vinculo === "mutuo" || vinculo === "pendiente";
}
