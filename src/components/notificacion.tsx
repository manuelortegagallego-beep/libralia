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

  // La cara y el nombre llevan a su perfil, que es desde donde se le pide
  // contacto. Por eso la fila ya no es un enlace entero: dos <a> anidados son
  // HTML inválido y el teclado se pierde. El destino del aviso (el libro, el
  // hilo) baja a una línea de acción propia, que además dice a dónde va en vez
  // de hacerlo adivinar.
  const perfil = notificacion.actor ? `/perfil/${notificacion.actor.username}` : null;

  const cara = (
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
  );

  const contenido = (
    <>
      {perfil ? (
        <Link
          href={perfil}
          aria-label={`Ver el perfil de ${nombre}`}
          className="flex-none rounded-full transition hover:opacity-80"
        >
          {cara}
        </Link>
      ) : (
        cara
      )}

      <p className="min-w-0 flex-1 text-[12px] leading-[16px] text-[#555064]">
        {antes}
        {perfil ? (
          <Link href={perfil} className="font-bold text-[#2B2440] hover:underline">
            {nombre}
          </Link>
        ) : (
          <span className="font-bold text-[#2B2440]">{nombre}</span>
        )}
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

  const evento = eventoDeNotificacion(notificacion);

  // A dónde lleva el aviso, como enlace con su nombre. En una solicitud de
  // contacto el destino ES el perfil, al que ya llevan la cara y el nombre:
  // ahí no se repite.
  const accion =
    destino && destino !== perfil ? (
      <Link
        href={destino}
        className="self-start text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:underline"
      >
        {notificacion.kind === "mensaje"
          ? "Abrir la conversación"
          : evento
            ? "Ver la conversación"
            : "Ver el libro"}
      </Link>
    ) : null;

  return (
    <li className={`${marco} flex flex-col gap-[8px]`}>
      <div className={fila}>{contenido}</div>
      {/* En fila: son dos enlaces cortos y apilados se comían dos líneas de
          alto en cada aviso. `items-start` para que al abrirse la caja de
          responder no estire el otro enlace. */}
      {(accion || evento) && (
        <div className="flex flex-wrap items-start gap-x-[14px] gap-y-[6px]">
          {accion}
          {evento && destino && (
            <ResponderNotificacion fuente={evento.fuente} eventId={evento.id} />
          )}
        </div>
      )}
    </li>
  );
}
