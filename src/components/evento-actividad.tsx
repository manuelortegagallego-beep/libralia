import Link from "next/link";
import { describir, hace, type Evento } from "@/lib/actividad";
import { type Reactor, type ReaccionesEvento } from "@/lib/reacciones";
import { actualizarEstado } from "@/lib/libros-actions";
import { type Comentario } from "@/lib/comentarios";
import { Reacciones } from "./reacciones";
import { Comentarios } from "./comentarios";
import { Avatar } from "./avatar";
import { BOTON_TARJETA } from "./botones";
import { BotonEnvio, EnlaceAccion } from "./boton-accion";
import { PortadaGrande } from "./tarjeta-libro";
import { Estrellas } from "./iconos";

// Una sola tarjeta de evento para /actividad y para el resumen de la portada.
// `compacta` esconde la reseña: en la portada solo caben tres o cuatro y la
// reseña larga se come la sección entera.
//
// Disposición (18-12-2026, revisada el 27-12-2026): portada a la izquierda y
// texto a su derecha, con las reacciones dentro de esa columna, debajo del
// título y la valoración. Antes las reacciones compartían una fila al pie con
// los botones de añadir, que son otra cosa: reaccionar es un gesto hacia el
// otro y no toca tu biblioteca.
//
// EL 27-12-2026 LA PORTADA PASA A 104x146, la misma del carrusel de Inicio, y
// eso obliga a mover los botones: a la derecha del todo dejaban la columna de
// texto en unos 128 px, donde las tres reacciones (que piden ~147) ya no
// caben. Ahora van DENTRO de la columna, al final y uno al lado del otro con
// `BOTON_PAREJA`, así que además miden lo mismo — antes cada uno medía lo que
// su texto y "Me lo apunto" salía más ancho que "Lo he leído". Las reacciones
// siguen separadas de ellos, que era lo que importaba de la nota de arriba.
export function EventoActividad({
  evento,
  portada,
  autor,
  fotoActor,
  reacciones,
  comentarios = [],
  yo,
  yaLoTengo,
  compacta = false,
  volverA,
}: {
  evento: Evento;
  portada: string | null;
  // Las vistas del feed no llevan autor: se pide aparte, como la portada.
  autor?: string | null;
  // URL ya firmada de la foto del contacto, o null si no tiene (entonces se
  // pinta el monograma).
  fotoActor: string | null;
  reacciones: ReaccionesEvento;
  // Los comentarios ya cargados del evento. En la portada no se pintan: la
  // sección solo enseña tres eventos y la caja de escribir se la comería.
  comentarios?: Comentario[];
  // Quien está mirando: hace falta para pintar su propia reacción al
  // instante, antes de que conteste el servidor.
  yo: Reactor;
  yaLoTengo: boolean;
  compacta?: boolean;
  // Pantalla a la que devolver tras guardar. Sin esto, apuntarse un libro
  // desde Actividad te dejaba en la ficha del libro, lejos de la lista que
  // estabas leyendo. Lleva el ancla de esta tarjeta, así que se vuelve a la
  // misma altura de la lista y no al principio.
  volverA?: string;
}) {
  const nombre = evento.actor_display_name || `@${evento.actor_username}`;
  const ancla = `ev-${evento.event_id}`;
  const volver = volverA ? `${volverA}#${ancla}` : undefined;
  const sufijoVolver = volver ? `&volver=${encodeURIComponent(volver)}` : "";

  return (
    <li
      id={ancla}
      // `scroll-mt` deja la tarjeta despegada del borde al volver por el
      // ancla, que si no queda pegada arriba y parece cortada.
      className="scroll-mt-4 flex flex-col gap-[9px] rounded-2xl border border-[#F3F4F6] px-[11px] py-[10px]"
    >
      <div className="flex items-center gap-2">
        <Avatar
          url={fotoActor}
          displayName={evento.actor_display_name}
          username={evento.actor_username}
        />
        <Link
          href={`/perfil/${evento.actor_username}`}
          className="min-w-0 flex-1 truncate text-[13px] font-bold leading-4 text-[#2B2440] hover:underline"
        >
          {nombre}
        </Link>
        <time
          dateTime={evento.event_at}
          title={new Date(evento.event_at).toLocaleString("es-ES")}
          className="flex-none text-[11px] leading-[14px] text-[#6B7280]"
        >
          {hace(evento.event_at)}
        </time>
      </div>

      <div className="flex items-start gap-3">
        <Link href={`/libros/${evento.work_id}`} className="flex-none" aria-hidden tabIndex={-1}>
          <PortadaGrande url={portada} />
        </Link>

        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <p className="text-[11px] font-medium leading-[14px] text-[#6B7280]">
            {describir(evento)}
          </p>
          <Link
            href={`/libros/${evento.work_id}`}
            className="truncate text-[13px] font-bold leading-4 text-[#2B2440] hover:underline"
          >
            {evento.titulo}
          </Link>
          <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
            {autor || "Autor desconocido"}
          </p>

          {/* Solo las estrellas: el "4,5 / 5" al lado se comía el ancho de una
              columna que ahora es más estrecha. `Estrellas` deja el valor en
              un `sr-only`, así que quien usa lector de pantalla sigue
              oyéndolo. */}
          {evento.kind === "lectura" && evento.rating && (
            <Estrellas valor={evento.rating} etiqueta={false} />
          )}

          {!compacta && evento.kind === "lectura" && evento.review && (
            <div className="text-[11px] leading-[14px] text-[#555064]">
              {evento.contains_spoilers ? (
                <details>
                  <summary className="cursor-pointer text-[#6B7280]">
                    Contiene spoilers · mostrar reseña
                  </summary>
                  <p className="mt-1 whitespace-pre-wrap">«{evento.review}»</p>
                </details>
              ) : (
                <p className="whitespace-pre-wrap">«{evento.review}»</p>
              )}
            </div>
          )}

          <div className="pt-[2px]">
            <Reacciones
              fuente={evento.kind}
              eventId={evento.event_id}
              inicial={reacciones}
              yo={yo}
            />
          </div>

          {/* Ninguno de los dos es una reacción: los dos añaden el libro a TU
              biblioteca, por las mismas acciones que el resto de altas. "Me lo
              apunto" lo deja en "lo quiero" de un toque y no te saca de aquí;
              "Lo he leído" lleva al formulario de siempre, donde se rellenan
              estado, valoración, reseña, nota, fecha y visibilidad, y vuelve a
              esta misma tarjeta. Los dos avisan a quien publicó el evento. */}
          {!yaLoTengo && (
            // Rejilla de dos columnas iguales, no flex: ver `BOTON_TARJETA`.
            <div className="grid grid-cols-2 gap-[5px] pt-[2px]">
              <EnlaceAccion
                href={`/libros/${evento.work_id}/leido?de=${evento.kind}&ev=${evento.event_id}${sufijoVolver}`}
                className={BOTON_TARJETA}
              >
                Lo he leído
              </EnlaceAccion>
              <form action={actualizarEstado.bind(null, evento.work_id)}>
                <input type="hidden" name="estado" value="lo_quiero" />
                {/* De qué evento viene, para avisar a quien lo publicó. */}
                <input type="hidden" name="avisar_fuente" value={evento.kind} />
                <input type="hidden" name="avisar_evento" value={evento.event_id} />
                {volver && <input type="hidden" name="volver" value={volver} />}
                <BotonEnvio className={BOTON_TARJETA}>Me lo apunto</BotonEnvio>
              </form>
            </div>
          )}
        </div>
      </div>

      {!compacta && (
        <Comentarios
          fuente={evento.kind}
          eventId={evento.event_id}
          inicial={comentarios}
          yo={yo}
          // En el feed nunca ves tus propios eventos, así que aquí nadie es el
          // dueño: moderar su muro se hace desde la ficha de su libro.
          puedoModerar={false}
        />
      )}
    </li>
  );
}
