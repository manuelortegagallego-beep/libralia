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
    const { count } = await supabase
      .from("contacts")
      .select("requester_id", { count: "exact", head: true })
      .eq("status", "accepted")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);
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
