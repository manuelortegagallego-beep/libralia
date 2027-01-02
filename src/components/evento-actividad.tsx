import Link from "next/link";
import { rutaDeObra } from "@/lib/obra-url";
import { describir, hace, type Evento } from "@/lib/actividad";
import { type Reactor, type ReaccionesEvento } from "@/lib/reacciones";
import { type Comentario } from "@/lib/comentarios";
import { Reacciones } from "./reacciones";
import { Comentarios } from "./comentarios";
import { Avatar } from "./avatar";
import { PortadaGrande } from "./portada-grande";
import { AccionesTarjeta } from "./tarjeta-libro";
import { ModalLibro } from "./modal-libro";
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
  slug,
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
  // El enlace legible de la ficha (§12). Las vistas del feed no lo traen:
  // lo pide `buscarSlugs` aparte, como la portada y el autor.
  slug?: string | null;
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

      {/* EL LIBRO ENTERO ABRE EL MODAL (28-12-2026), y con él se fueron los
          dos botones que había al pie: "Lo he leído" y "Me lo apunto" viven
          ahora ahí dentro, junto al de comprar. Lo que NO entra en el
          disparador son las reacciones y los comentarios, que no hablan del
          libro sino del evento. */}
      <ModalLibro
        workId={evento.work_id}
        titulo={evento.titulo}
        autor={autor}
        portada={portada}
        href={rutaDeObra({ id: evento.work_id, slug })}
        disparador={
          <span className="flex items-start gap-3">
            <span className="flex-none">
              <PortadaGrande url={portada} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <span className="block text-[11px] font-medium leading-[14px] text-[#6B7280]">
                {describir(evento)}
              </span>
              {/* EL TÍTULO A TRES LÍNEAS, no recortado (29-12-2026). La
                  portada mide 146 px de alto y a su lado el texto ocupaba
                  unos 60: sobraba hueco, y el recorte se comía justo lo que
                  distingue un libro de otro en los títulos largos que
                  devuelve Google ("Patria: basado en la novela homónima
                  de…"). Tres líneas y no las que hagan falta, para que dos
                  tarjetas seguidas sigan midiendo parecido. */}
              <span className="line-clamp-3 text-[13px] font-bold leading-4 text-[#2B2440]">
                {evento.titulo}
              </span>
              <span className="line-clamp-2 text-[11px] leading-[13px] text-[#6B7280]">
                {autor || "Autor desconocido"}
              </span>
              {/* Solo las estrellas: el "4,5 / 5" al lado se comía el ancho.
                  `Estrellas` deja el valor en un `sr-only`, así que quien usa
                  lector de pantalla sigue oyéndolo. */}
              {evento.kind === "lectura" && evento.rating ? (
                <Estrellas valor={evento.rating} etiqueta={false} />
              ) : null}
            </span>
          </span>
        }
        // Ninguno de los dos es una reacción: los dos añaden el libro a TU
        // biblioteca, y los dos avisan a quien publicó el evento (§4.15).
        acciones={
          yaLoTengo ? undefined : (
            <AccionesTarjeta
              workId={evento.work_id}
              titulo={evento.titulo}
              volver={volver ?? ""}
              aviso={{ fuente: evento.kind, evento: evento.event_id }}
            />
          )
        }
      />

      {/* Fuera del disparador, y A LO ANCHO de la tarjeta. Estaban en la
          columna de texto desde el 18-12-2026, para separarlas de los botones
          de biblioteca; sin esos botones ya no hay de qué separarlas, y a lo
          ancho los tres iconos dejan de ir justos de sitio. */}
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

      {/* REACCIONES Y "COMENTAR" COMPARTEN FILA desde el 02-01-2027: los
          tres iconos a la izquierda y el bocadillo a la derecha. Eran dos
          renglones seguidos de cromo bajo cada tarjeta, y en una lista de
          diez eventos eso es la mitad del scroll. En la portada (`compacta`)
          no hay comentarios —la sección solo enseña tres eventos y la caja de
          escribir se la comería—, así que ahí las reacciones van solas. */}
      {compacta ? (
        <Reacciones
          fuente={evento.kind}
          eventId={evento.event_id}
          inicial={reacciones}
          yo={yo}
        />
      ) : (
        <Comentarios
          fuente={evento.kind}
          eventId={evento.event_id}
          inicial={comentarios}
          yo={yo}
          // En el feed nunca ves tus propios eventos, así que aquí nadie es el
          // dueño: moderar su muro se hace desde la ficha de su libro.
          puedoModerar={false}
          aLaIzquierda={
            <Reacciones
              fuente={evento.kind}
              eventId={evento.event_id}
              inicial={reacciones}
              yo={yo}
            />
          }
        />
      )}
    </li>
  );
}
