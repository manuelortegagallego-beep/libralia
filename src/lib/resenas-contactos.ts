import type { SupabaseClient } from "@supabase/supabase-js";
import { firmarAvatares } from "./avatares";

// Lo que han escrito OTROS sobre este libro (28-12-2026).
//
// POR QUÉ EXISTE. Las reseñas de un contacto se leían debajo de cada fila de
// su estantería, y al pasar esa lista a rejilla de tres (CLAUDE.md §12) ahí
// solo cabe un recorte. Hacía falta un sitio donde la reseña se lea entera, y
// el sitio natural es la ficha del libro: es donde ya están "Reacciones de
// tus contactos" y "Comentarios de tus contactos", y es la pantalla a la que
// se llega desde la tarjeta.
//
// PRIVACIDAD (CLAUDE.md §4.1 y §4.9). No hay función nueva ni política nueva,
// y no hace falta ninguna de las dos:
//
//   - La consulta va con **el cliente del usuario**, así que `can_view` ya ha
//     decidido qué lecturas pasan: las propias no (se filtran aquí, porque la
//     ficha ya las pinta arriba), las de un contacto que comparte, y las
//     públicas. Un bloqueo en cualquier sentido las corta antes de llegar.
//   - El join a `user_books` es `!inner`, así que una lectura cuyo libro no se
//     puede ver tampoco sale. En la práctica no puede pasar —una lectura nunca
//     es más pública que su libro (§4.3)—, pero no se apoya en eso.
//   - Los nombres salen de `tarjetas_de_perfil` (§4.17) y no de `profiles`,
//     por lo mismo que en mensajes: `profiles_select` solo deja leer el perfil
//     de tus contactos, y una lectura **pública** puede ser de alguien que no
//     lo es. Sin esto, su reseña saldría firmada por "alguien".
//
// No copia nada: se lee en cada visita con RLS aplicada, así que en cuanto
// alguien deja de compartir o hay un bloqueo, deja de enseñarse.

export type ResenaDeContacto = {
  id: string;
  autorId: string;
  username: string;
  nombre: string;
  avatar: string | null;
  rating: number | null;
  texto: string;
  spoilers: boolean;
  fecha: string | null;
};

// Tope alto a propósito: en la beta un libro no tiene veinte reseñas, y
// cortar por diez obligaría a inventar un "ver más" que todavía no hace falta.
const TOPE = 20;

export async function resenasDeContactos(
  supabase: SupabaseClient,
  workId: string,
  miId: string
): Promise<ResenaDeContacto[]> {
  const { data } = await supabase
    .from("reading_sessions")
    .select("id, user_id, rating, review, contains_spoilers, finished_on, created_at, user_books!inner(work_id)")
    .eq("user_books.work_id", workId)
    .eq("outcome", "finished")
    .neq("user_id", miId)
    .not("review", "is", null)
    .order("created_at", { ascending: false })
    .limit(TOPE)
    .returns<
      {
        id: string;
        user_id: string;
        rating: number | null;
        review: string | null;
        contains_spoilers: boolean | null;
        finished_on: string | null;
      }[]
    >();

  const filas = (data ?? []).filter((f) => f.review?.trim());
  if (filas.length === 0) return [];

  type Tarjeta = {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  };

  const autores = [...new Set(filas.map((f) => f.user_id))];
  const { data: tarjetas } = await supabase.rpc("tarjetas_de_perfil", { p_ids: autores });
  const porId = new Map<string, Tarjeta>(
    ((tarjetas ?? []) as Tarjeta[]).map((t) => [t.id, t])
  );

  const firmadas = await firmarAvatares(
    supabase,
    [...porId.values()].map((t) => t.avatar_url)
  );

  return filas.map((f) => {
    const t = porId.get(f.user_id);
    const username = t?.username ?? "";
    return {
      id: f.id,
      autorId: f.user_id,
      username,
      nombre: t?.display_name || (username ? `@${username}` : "Alguien"),
      avatar: t?.avatar_url ? (firmadas.get(t.avatar_url) ?? null) : null,
      rating: f.rating,
      texto: f.review!.trim(),
      spoilers: Boolean(f.contains_spoilers),
      fecha: f.finished_on,
    };
  });
}
