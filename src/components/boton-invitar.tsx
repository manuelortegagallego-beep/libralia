import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { enlaceDeInvitacion, mensajeDeInvitacion } from "@/lib/invitacion";
import { InvitarAmigo } from "./invitar-amigo";

// El enlace sale del nombre de usuario de quien mira, así que esto es por
// usuario y nunca se puede precalcular ni cachear (CLAUDE.md §4.8).
//
// `maximoContactos` sirve para la portada de Actividad, donde el botón solo
// sale mientras todavía queda círculo por construir.
export async function BotonInvitar({
  maximoContactos,
  variante,
}: {
  maximoContactos?: number;
  variante?: "secundario" | "principal" | "banner";
}) {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
  if (!user) return null;

  if (maximoContactos !== undefined) {
    // A cuánta gente sigue. Desde el 31-12-2026 el vínculo es direccional, y
    // el que cuenta aquí es este: invitar sirve para tener a quien leer, no
    // para tener quien te lea.
    const { count } = await supabase
      .from("follows")
      .select("followee_id", { count: "exact", head: true })
      .eq("follower_id", user.id)
      .eq("status", "accepted");
    if ((count ?? 0) >= maximoContactos) return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .single();
  if (!profile?.username) return null;

  const enlace = await enlaceDeInvitacion(profile.username);

  return (
    <InvitarAmigo
      enlace={enlace}
      mensaje={mensajeDeInvitacion(enlace)}
      variante={variante}
    />
  );
}
