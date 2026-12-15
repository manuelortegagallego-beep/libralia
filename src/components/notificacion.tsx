import Link from "next/link";
import { hace } from "@/lib/actividad";
import {
  describeNotificacion,
  enlaceNotificacion,
  eventoDeNotificacion,
  type Notificacion,
} from "@/lib/notificaciones";
import { TIPOS_REACCION } from "@/lib/reacciones";
import { Avatar } from "./avatar";
import { IconoReaccion } from "./iconos";
import { ResponderNotificacion } from "./responder-notificacion";

// Una notificación: cara, frase y cuándo. El nombre va DENTRO de la frase,
// en negrita ("A Maripaz también le gusta «X»."), no en una línea aparte:
// así se lee de un vistazo, que es lo único que se hace en esta pestaña.
export function NotificacionFila({
  notificacion,
  foto,
}: {
  notificacion: Notificacion;
  // URL ya firmada de la foto del actor, si la tiene y se puede ver.
  foto: string | null;
}) {
  const { antes, nombre, despues } = describeNotificacion(notificacion);
  const destino = enlaceNotificacion(notificacion);
  const sinLeer = !notificacion.read_at;
  const tipo = notificacion.reaction_kind
    ? TIPOS_REACCION.find((t) => t.kind === notificacion.reaction_kind)
    : undefined;

  const contenido = (
    <>
      <div className="relative flex-none">
        <Avatar
          url={foto}
          displayName={notificacion.actor?.display_name ?? null}
          username={notificacion.actor?.username ?? "?"}
        />
        {/* La reacción, como chapa sobre la cara: dice de qué va el aviso
            antes de leerlo. Solo la llevan las de reacción. */}
        {tipo && (
          <span
            style={{ color: tipo.color, backgroundColor: tipo.fondo }}
            className="absolute -bottom-[2px] -left-[3px] flex h-[15px] w-[15px] items-center justify-center rounded-full border border-white"
          >
            <IconoReaccion kind={tipo.kind} relleno className="h-[9px] w-[9px]" />
          </span>
        )}
      </div>

      <p className="min-w-0 flex-1 text-[12px] leading-[16px] text-[#555064]">
        {antes}
        <span className="font-bold text-[#2B2440]">{nombre}</span>
        {despues}
      </p>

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

  const marco = `rounded-2xl border px-[11px] py-[10px] ${
    sinLeer ? "border-[#DAD2F8] bg-[#FBFAFE]" : "border-[#F3F4F6]"
  }`;
  const fila = "flex items-center gap-[9px]";

  // Los avisos de comentario llevan debajo la caja de responder. Entonces la
  // fila NO puede ser un enlace entero: un botón dentro de un <a> es HTML
  // inválido y el teclado se pierde. El enlace se queda en la parte de arriba,
  // que es la que se lee, y la respuesta va fuera de él.
  const evento = eventoDeNotificacion(notificacion);
  if (evento && destino) {
    return (
      <li className={`${marco} flex flex-col gap-[8px]`}>
        <Link href={destino} className={`${fila} -m-[4px] rounded-xl p-[4px] transition hover:bg-[#FAFAFA]`}>
          {contenido}
        </Link>
        <ResponderNotificacion fuente={evento.fuente} eventId={evento.id} hilo={destino} />
      </li>
    );
  }

  return (
    <li>
      {destino ? (
        <Link href={destino} className={`${marco} ${fila} transition hover:bg-[#FAFAFA]`}>
          {contenido}
        </Link>
      ) : (
        <div className={`${marco} ${fila}`}>{contenido}</div>
      )}
    </li>
  );
}
