import Link from "next/link";
import { hace } from "@/lib/actividad";
import {
  describeNotificacion,
  enlaceNotificacion,
  nombreActor,
  type Notificacion,
} from "@/lib/notificaciones";
import { Avatar } from "./avatar";

// Una notificación. Misma forma que las tarjetas de Actividad para que la
// pestaña de al lado no parezca otra app: cara, nombre, frase y cuándo.
export function NotificacionFila({
  notificacion,
  foto,
}: {
  notificacion: Notificacion;
  // URL ya firmada de la foto del actor, si la tiene y se puede ver.
  foto: string | null;
}) {
  const nombre = nombreActor(notificacion.actor);
  const destino = enlaceNotificacion(notificacion);
  const sinLeer = !notificacion.read_at;

  const contenido = (
    <>
      <Avatar
        url={foto}
        displayName={notificacion.actor?.display_name ?? null}
        username={notificacion.actor?.username ?? "?"}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <p className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">{nombre}</p>
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          {describeNotificacion(notificacion)}
        </p>
      </div>
      <div className="flex flex-none flex-col items-end gap-[4px]">
        <time
          dateTime={notificacion.created_at}
          title={new Date(notificacion.created_at).toLocaleString("es-ES")}
          className="text-[11px] leading-[14px] text-[#6B7280]"
        >
          {hace(notificacion.created_at)}
        </time>
        {sinLeer && (
          <span
            aria-label="Sin leer"
            className="h-[7px] w-[7px] rounded-full bg-[#5B3FE0]"
          />
        )}
      </div>
    </>
  );

  const clases = `flex items-center gap-[9px] rounded-2xl border px-[11px] py-[10px] ${
    sinLeer ? "border-[#DAD2F8] bg-[#FBFAFE]" : "border-[#F3F4F6]"
  }`;

  return (
    <li>
      {destino ? (
        <Link href={destino} className={`${clases} transition hover:bg-[#FAFAFA]`}>
          {contenido}
        </Link>
      ) : (
        <div className={clases}>{contenido}</div>
      )}
    </li>
  );
}
