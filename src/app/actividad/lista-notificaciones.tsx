import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { EstadoVacio } from "@/components/pantalla";
import { NotificacionFila } from "@/components/notificacion";
import { cargarNotificaciones } from "@/lib/notificaciones";
import { marcarNotificacionesLeidas } from "@/lib/notificaciones-actions";
import { firmarAvatares } from "@/lib/avatares";

// La pestaña de notificaciones de Actividad.
//
// Se marcan como leídas al entrar, no una a una: lo que importa es que no se
// repita el aviso, y marcarlas de golpe evita una acción por fila. Se hace
// DESPUÉS de leerlas para que esta misma visita todavía las enseñe
// resaltadas; a partir de la siguiente, ya no.
export async function ListaNotificaciones() {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
  if (!user) {
    redirect("/login");
  }

  const notificaciones = await cargarNotificaciones(supabase, user.id);

  if (notificaciones.length === 0) {
    return (
      <EstadoVacio
        titulo="Aquí te avisamos"
        texto={
          <>
            Cuando alguien te mande una solicitud, reaccione a tus lecturas o
            se apunte un libro tuyo, te lo contamos aquí.
          </>
        }
      />
    );
  }

  const firmadas = await firmarAvatares(
    supabase,
    notificaciones.map((n) => n.actor?.avatar_url)
  );

  if (notificaciones.some((n) => !n.read_at)) {
    await marcarNotificacionesLeidas();
  }

  return (
    <ul className="flex flex-col gap-[10px]">
      {notificaciones.map((n) => (
        <NotificacionFila
          key={n.id}
          notificacion={n}
          foto={firmadas.get(n.actor?.avatar_url ?? "") ?? null}
        />
      ))}
    </ul>
  );
}
