import Link from "next/link";
import type { ReactNode } from "react";
import { IconoLibro } from "./iconos";
import { portadaNormalizada } from "@/lib/portadas";
import { BOTON_TARJETA } from "./botones";
import { BotonEnvio, EnlaceAccion } from "./boton-accion";
import { actualizarEstado } from "@/lib/libros-actions";

// La tarjeta de un libro dentro de un carrusel horizontal (27-12-2026).
//
// Es la segunda forma de enseñar un libro, al lado de <FilaLibro>, y no
// sustituye a nadie: las listas verticales (Biblioteca, Buscar, Actividad, la
// estantería de un contacto) siguen leyéndose igual que siempre. Esto es solo
// para las secciones de la PORTADA, que no son listas que se recorren sino
// escaparates de cinco libros que se miran de un vistazo — y ahí la portada,
// que es lo que identifica un libro, iba a 50x70 y no se veía.
//
// Aquí va al DOBLE: 104x146. De ahí sale todo lo demás, porque la tarjeta mide
// lo que la portada y el texto tiene que caber debajo: título y autor a una
// sola línea, recortados con "…" cuando no caben. Una sola línea no es pereza,
// es lo que garantiza que todas las tarjetas de una fila midan exactamente lo
// mismo; si el título pudiera ocupar dos, los botones de unas quedarían a una
// altura y los de otras a otra, que en horizontal se ve enseguida.

// El carrusel. Sangra hasta el borde de la pantalla (`-mx-[22px]` contra el
// `px-[22px]` del marco) y vuelve a meter el mismo padding por dentro: si
// cortara en el margen del contenido parecería que la fila se acaba ahí, y lo
// que tiene que parecer es que hay más a la derecha. Mismo recurso que las
// pestañas de <Pantalla>, barra de scroll escondida incluida.
export function Carrusel({ children }: { children: ReactNode }) {
  return (
    <ul className="-mx-[22px] flex snap-x gap-[10px] overflow-x-auto scroll-pl-[22px] px-[22px] pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </ul>
  );
}

// El hueco lila va SIEMPRE, y la portada encima si la hay. No es lo mismo que
// en <PortadaLibro>, que elige uno u otro, y la diferencia importa: el
// catálogo guarda URLs de Google que a veces ya no sirven, y entonces el <img>
// no pinta nada. A 50x70 eso era un hueco que no se notaba; a 104x146 es un
// rectángulo blanco en mitad del carrusel. Así, si la imagen no llega, debajo
// queda el mismo icono que cuando no hay portada — y sin JavaScript, que para
// un `onError` habría que convertir la tarjeta en componente de cliente.
export function PortadaGrande({ url }: { url?: string | null }) {
  return (
    <div className="relative flex h-[146px] w-[104px] items-center justify-center overflow-hidden rounded-[8px] bg-[#EDE7FB] text-[#5B3FE0]">
      <IconoLibro className="h-8 w-8" />
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
        <img
          src={portadaNormalizada(url) ?? url}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
}

export function TarjetaLibro({
  id,
  href,
  portada,
  titulo,
  autor,
  pie,
  encima,
  acciones,
}: {
  // El ancla a la que se vuelve tras guardar, cuando la pantalla la pasa en
  // `?volver=` (CLAUDE.md §12). En un carrusel el salto también es horizontal.
  id?: string;
  href: string;
  portada?: string | null;
  titulo: string;
  autor?: string | null;
  // Cuarta línea, dentro del enlace: la fecha en "Últimos leídos", el motivo
  // en "Recomendado para ti", el recuento en "Libros de la semana". Nunca
  // lleva enlaces, porque va dentro del enlace a la ficha.
  pie?: ReactNode;
  // Encima de la portada y FUERA del enlace: quién y cuándo, en "Lo último de
  // tu círculo". Va fuera porque el nombre enlaza a su perfil (CLAUDE.md §12)
  // y un <a> dentro de otro <a> es HTML inválido.
  encima?: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    // `flex-none` para que no se encojan al no caber: en un carrusel lo que
    // no cabe se sale, no se aprieta. `items-stretch` del contenedor estira
    // todos los <li> a la altura del más alto, y `mt-auto` pega los botones
    // abajo, así que quedan alineados aunque un título ocupe más o menos.
    <li id={id} className="flex w-[104px] flex-none snap-start flex-col gap-[7px]">
      {encima}
      <Link href={href} className="flex flex-col gap-[5px] transition hover:opacity-80">
        <PortadaGrande url={portada} />
        <p className="truncate text-[12px] font-bold leading-[15px] text-[#2B2440]">
          {titulo}
        </p>
        <p className="truncate text-[10px] leading-[12px] text-[#6B7280]">
          {autor || "Autor desconocido"}
        </p>
        {pie}
      </Link>
      {acciones && <div className="mt-auto flex flex-col gap-[5px] pt-[2px]">{acciones}</div>}
    </li>
  );
}

// El pie de una tarjeta, ya recortado. Se exporta para que las cuatro
// secciones lo pinten igual sin repetir las clases.
export function PieTarjeta({ children }: { children: ReactNode }) {
  return <span className="truncate text-[10px] leading-[12px] text-[#6B7280]">{children}</span>;
}

// Los dos botones de "llevarme este libro", para las tres secciones de la
// portada que los llevan. Estaban escritos tres veces en page.tsx con
// diferencias solo en los campos ocultos del aviso; aquí hay un solo sitio.
//
// `aviso` solo lo pasa "Lo último de tu círculo": detrás de esa tarjeta hay un
// evento concreto de una persona, así que apuntarse el libro se lo notifica
// (CLAUDE.md §4.15). En "Recomendado para ti" y "Libros de la semana" no hay a
// quién avisar —una es tu propia estantería y la otra un recuento de mucha
// gente— y por eso van sin él.
export function AccionesTarjeta({
  workId,
  titulo,
  volver,
  aviso,
}: {
  workId: string;
  titulo: string;
  volver: string;
  aviso?: { fuente: string; evento: string };
}) {
  const query = new URLSearchParams();
  if (aviso) {
    query.set("de", aviso.fuente);
    query.set("ev", aviso.evento);
  }
  query.set("volver", volver);

  return (
    <>
      <EnlaceAccion
        href={`/libros/${workId}/leido?${query}`}
        aria-label={`He leído «${titulo}»`}
        className={BOTON_TARJETA}
      >
        Lo he leído
      </EnlaceAccion>
      <form action={actualizarEstado.bind(null, workId)}>
        <input type="hidden" name="estado" value="lo_quiero" />
        {aviso && (
          <>
            <input type="hidden" name="avisar_fuente" value={aviso.fuente} />
            <input type="hidden" name="avisar_evento" value={aviso.evento} />
          </>
        )}
        <input type="hidden" name="volver" value={volver} />
        <BotonEnvio className={BOTON_TARJETA}>Me lo apunto</BotonEnvio>
      </form>
    </>
  );
}

// La misma portada grande, pero en fila y con la acción a la derecha
// (27-12-2026). Es lo que usa "Estás leyendo" en la portada.
//
// NO es un carrusel, y la diferencia es la acción: ahí solo caben dos libros y
// cada uno lleva "Lo he terminado", que es la acción principal de esa sección
// —la única de Inicio que cierra una lectura—. Debajo de una tarjeta de 104 px
// quedaría igual de ancha que los demás botones de la portada, y no es igual
// de importante: a la derecha de una fila ancha se lee como lo que es.
//
// El título puede ocupar DOS líneas aquí, al revés que en la tarjeta: en una
// fila no hay nada al lado cuya altura tenga que cuadrar con la suya.
export function FilaDestacada({
  href,
  portada,
  titulo,
  autor,
  accion,
}: {
  href: string;
  portada?: string | null;
  titulo: string;
  autor?: string | null;
  accion?: ReactNode;
}) {
  return (
    // El marco va en el <li> porque la acción no puede ir dentro del enlace a
    // la ficha: un <a> dentro de otro <a> es HTML inválido y rompe el teclado.
    <li className="flex items-center gap-3 rounded-2xl border border-[#F3F4F6] p-[11px]">
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-80">
        <PortadaGrande url={portada} />
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <p className="line-clamp-2 text-[13px] font-bold leading-4 text-[#2B2440]">
            {titulo}
          </p>
          <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
            {autor || "Autor desconocido"}
          </p>
        </div>
      </Link>
      {accion && <div className="flex-none">{accion}</div>}
    </li>
  );
}
