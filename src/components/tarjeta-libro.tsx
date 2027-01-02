import Link from "next/link";
import type { ReactNode } from "react";
import {
  BOTON_ESTADO,
  BOTON_MODAL,
  BOTON_TARJETA,
  PULSABLE,
  REJILLA_ESTADOS,
} from "./botones";
import { BotonEnvio } from "./boton-accion";
import { IconoCheck, IconoCorazon, IconoLibro, IconoReloj } from "./iconos";
import { ModalLibro } from "./modal-libro";
import { PortadaGrande } from "./portada-grande";

export { PortadaGrande };
import { actualizarEstado, marcarLeidoRapido } from "@/lib/libros-actions";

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
    // El ancho de la tarjeta lo pone AQUI, no <TarjetaLibro>, porque la misma
    // tarjeta sirve en un carrusel (104 px clavados, lo que no cabe se sale)
    // y en una rejilla (el ancho lo da la columna). `flex-none` es lo que
    // impide que se aprieten al no caber.
    // `overscroll-x-contain`: en WebKit, un scroller que llega al borde
    // físico de la pantalla puede encadenar su desplazamiento al documento, y
    // entonces la página entera se va de lado (ver globals.css).
    // `relative` es el cinturón de lo anterior: cualquier `position:
    // absolute` que entre en una tarjeta —un `sr-only`, un chip, una medalla—
    // cuelga de aquí y por tanto lo recorta este scroller, en vez de escaparse
    // al documento y ensancharlo (ver el `relative` de `Estrellas`).
    <ul className="relative -mx-[22px] flex snap-x gap-[10px] overflow-x-auto overscroll-x-contain scroll-pl-[22px] px-[22px] pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>li]:w-[104px] [&>li]:flex-none [&>li]:snap-start">
      {children}
    </ul>
  );
}

// Las mismas tarjetas, pero en rejilla de tres por fila (28-12-2026). Es lo
// que usan Biblioteca, "Sus lecturas" de Contactos y la estantería de un
// contacto: listas que se recorren enteras, donde un carrusel obligaría a
// arrastrar de lado para ver lo que ya está en pantalla.
//
// Tres columnas FIJAS, no `auto-fill`: a 390 px son 104 px por tarjeta, que
// es la medida de la portada en el resto de la app, y mantenerla igual es lo
// que hace que un libro se vea del mismo tamaño en todas partes.
//
// `items-stretch` (el de serie en grid) estira los <li> a la altura del más
// alto de su fila, y el `mt-auto` de las acciones los pega abajo: así los
// botones quedan alineados aunque un título ocupe más que otro.
export function RejillaLibros({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-3 gap-x-[10px] gap-y-[18px]">{children}</ul>
  );
}

export function TarjetaLibro({
  id,
  href,
  workId,
  anio,
  portada,
  titulo,
  autor,
  pie,
  encima,
  debajo,
  acciones,
  conModal = false,
  isbn13,
  textoCompra,
  enMiBiblioteca,
  alPulsar,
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
  // Entre el texto y los botones, y FUERA del enlace: la reseña de un
  // contacto en su estantería. Va fuera porque puede llevar un <details> para
  // plegar los spoilers, y un <details> dentro de un <a> no se puede abrir.
  //
  // Y va ANTES de las acciones, no después, para que el `mt-auto` de éstas
  // las siga pegando al fondo: así los botones de todas las tarjetas de una
  // misma fila quedan a la misma altura por larga que sea la reseña.
  debajo?: ReactNode;
  acciones?: ReactNode;
  // Con modal (28-12-2026), las `acciones` NO van debajo de la portada sino
  // dentro de él, y la tarjeta entera pasa a ser el disparador. Es el modo
  // normal de todas las listas; sin él la tarjeta es un enlace a secas.
  //
  // Hacen falta `workId` y `anio` porque el modal enseña la ficha en pequeño:
  // portada, título, autor, año y la sinopsis, que pide por id al abrirse.
  conModal?: boolean;
  workId?: string;
  anio?: number | string | null;
  // Para el botón de compra del modal, que sale SIEMPRE (CLAUDE.md §7). El
  // ISBN solo afina la búsqueda: sin él se busca por título y autor.
  isbn13?: string | null;
  textoCompra?: string;
  // Si el libro ya está en la biblioteca de quien mira: solo cambia cómo se
  // llama el pie del modal (02-01-2027). Ver `ModalLibro`.
  enMiBiblioteca?: boolean;
  // La tercera forma de disparo, y la menos frecuente: en /buscar la tarjeta
  // no navega ni abre el modal, sino que despliega ahí mismo el formulario de
  // alta (CLAUDE.md §5.2). Gana a `conModal` y al enlace.
  alPulsar?: () => void;
}) {
  const cuerpo = (
    <span className="flex min-w-0 flex-col gap-[5px]">
      <PortadaGrande url={portada} className="aspect-[104/146] w-full" />
      <span className="block truncate text-[12px] font-bold leading-[15px] text-[#2B2440]">
        {titulo}
      </span>
      <span className="block truncate text-[10px] leading-[12px] text-[#6B7280]">
        {autor || "Autor desconocido"}
      </span>
      {pie}
    </span>
  );

  return (
    // `items-stretch` del contenedor estira todos los <li> a la altura del
    // más alto de su fila, de modo que las tarjetas se alinean aunque un
    // título o una reseña ocupen más que otros.
    <li id={id} className="flex min-w-0 flex-col gap-[7px]">
      {encima}
      {alPulsar ? (
        <button
          type="button"
          onClick={alPulsar}
          className={`w-full text-left transition ${PULSABLE} hover:opacity-80`}
        >
          {cuerpo}
        </button>
      ) : conModal ? (
        // SIN `&& workId`, y no es un detalle. Un resultado de Google todavía
        // no es una obra nuestra, así que no tiene `workId`: con esa condición
        // caía al <Link> de la vista previa y sus cuatro acciones —las que
        // §4.23 añadió el 31-12-2026, por ser "la mitad que más importa: un
        // libro que todavía no está en nuestro catálogo es el caso corriente
        // de quien añade su primero"— no se pintaban NUNCA, porque solo las
        // pinta el modal. O sea que el código estaba escrito y era
        // inalcanzable, y añadir un libro que no tenemos volvía a costar
        // entrar en la vista previa, que es justo el paso que se quitó.
        // `ModalLibro` ya aceptaba `workId` nulo y ya se protege (no pide la
        // sinopsis sin él), así que no hacía falta nada más.
        <ModalLibro
          workId={workId}
          titulo={titulo}
          autor={autor}
          anio={anio}
          portada={portada}
          isbn13={isbn13}
          textoCompra={textoCompra}
          enMiBiblioteca={enMiBiblioteca}
          href={href}
          disparador={cuerpo}
          acciones={acciones}
        />
      ) : (
        <Link href={href} className="transition hover:opacity-80">
          {cuerpo}
        </Link>
      )}
      {debajo}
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
  variante = "modal",
}: {
  workId: string;
  titulo: string;
  volver: string;
  aviso?: { fuente: string; evento: string };
  // YA NO HAY `estado`, y es consecuencia de quitar el enlace al formulario:
  // servía para que el de "Leído" naciera con el chip de la pestaña desde la
  // que se pulsó "+ Añadir" (§5.2). Con los cuatro estados a la vista en la
  // rejilla, eso se elige de un toque y no hay chip que preseleccionar.
  // "modal" es la pila ancha del modal de un libro, que es donde viven las
  // acciones desde el 28-12-2026. "tarjeta" son los botones de 104 px bajo
  // la portada, que ya no usa ninguna lista y se conserva por si vuelve a
  // hacer falta en un sitio sin modal.
  variante?: "modal" | "tarjeta";
}) {
  const estilo = variante === "modal" ? BOTON_MODAL : BOTON_TARJETA;

  // Los campos que comparten los cuatro botones: a dónde volver y, si lo
  // hay, el evento al que avisar (§4.15).
  const ocultos = (
    <>
      {aviso && (
        <>
          <input type="hidden" name="avisar_fuente" value={aviso.fuente} />
          <input type="hidden" name="avisar_evento" value={aviso.evento} />
        </>
      )}
      <input type="hidden" name="volver" value={volver} />
    </>
  );

  // LOS CUATRO ESTADOS SE GUARDAN DE UN TOQUE (31-12-2026). Hasta hoy "Me lo
  // apunto" era de un toque y "Lo he leído" abría un formulario de seis
  // campos, y ese era el paso que la mitad de las cuentas de la beta no daba
  // (§8). El formulario no se ha ido: baja a "Añadir valoración y reseña",
  // debajo, que es donde tiene sentido —después de haber guardado el libro,
  // y solo si se quiere—.
  //
  // "Lo he leído" puede acabar llevando igualmente al formulario, y es a
  // propósito: si el libro ya tiene una lectura terminada, lo que se estaría
  // guardando es una RELECTURA, y eso se avisa (§5.10). Lo decide la acción,
  // porque es la única que tiene ese dato.
  // EN REJILLA DE DOS Y CON ICONO desde el 02-01-2027 (decisión del titular).
  // Apilados a lo ancho eran cuatro líneas de texto que había que leer
  // enteras, y con el botón de compra y el pie sumaban seis botones en
  // columna. En 2×2 se reconocen por el icono y ocupan la mitad de alto.
  //
  // Y SE FUE "Añadir valoración y reseña", que iba debajo: el modal es para
  // decidir, y reseñar es trabajo de la ficha. Quien ya tiene el libro llega
  // allí igual, porque el pie del modal pasa a decir "Reseña y valoración"
  // en cuanto es suyo (ver `ModalLibro`).
  const rejilla = variante === "modal";
  const clase = rejilla ? BOTON_ESTADO : estilo;
  const icono = (I: typeof IconoCheck) =>
    rejilla ? <I className="h-[17px] w-[17px]" /> : null;

  const botones = (
    <>
      <form action={marcarLeidoRapido.bind(null, workId)}>
        {ocultos}
        <input type="hidden" name="estado" value="leido" />
        <BotonEnvio className={clase} aria-label={`He leído «${titulo}»`}>
          {icono(IconoCheck)}
          Lo he leído
        </BotonEnvio>
      </form>
      <form action={actualizarEstado.bind(null, workId)}>
        {ocultos}
        <input type="hidden" name="estado" value="leyendo" />
        <BotonEnvio className={clase}>
          {icono(IconoLibro)}
          Lo estoy leyendo
        </BotonEnvio>
      </form>
      <form action={actualizarEstado.bind(null, workId)}>
        {ocultos}
        <input type="hidden" name="estado" value="pendiente" />
        <BotonEnvio className={clase}>
          {icono(IconoReloj)}
          Lo tengo pendiente
        </BotonEnvio>
      </form>
      <form action={actualizarEstado.bind(null, workId)}>
        {ocultos}
        <input type="hidden" name="estado" value="lo_quiero" />
        <BotonEnvio className={clase}>
          {icono(IconoCorazon)}
          Me lo apunto
        </BotonEnvio>
      </form>
    </>
  );

  return rejilla ? <div className={REJILLA_ESTADOS}>{botones}</div> : botones;
}

// La misma portada grande, pero en fila (27-12-2026, rehecha el 28-12-2026).
// Es lo que usa "Estás leyendo" en la portada.
//
// NO es un carrusel, y la diferencia es la acción: ahí solo caben dos libros y
// cada uno lleva "Lo he terminado", que es la acción principal de esa sección
// —la única de Inicio que cierra una lectura—.
//
// VA SIN MARCO, como las tarjetas de los carruseles de debajo. Lo llevó unas
// horas (`rounded-2xl border`) y era la única sección de la portada con una
// caja alrededor de cada fila, lo que la hacía parecer de otra app.
//
// Y EL TÍTULO VA ENTERO, que es lo que de verdad pedía el cambio: a 104 px de
// portada más un botón a la derecha, la columna del medio se quedaba en unos
// 130 px y "Maldita Roma (Serie Julio César 2): La conquista del poder de
// Julio César" se leía como "Maldita Roma (Serie Julio…". Sin botón al lado,
// el texto se queda con el ancho entero de la fila. El autor sigue a una
// línea: ahí el recorte no esconde nada que no se adivine.
//
// Desde el 28-12-2026 la fila entera ABRE EL MODAL, y "Lo he terminado" vive
// dentro de él. Cuesta un toque más que el atajo que tenía, y se acepta: era
// el único botón suelto que quedaba en la portada, y dejarlo habría sido
// mantener dos lenguajes en la misma pantalla.
export function FilaDestacada({
  href,
  workId,
  anio,
  portada,
  titulo,
  autor,
  accion,
}: {
  href: string;
  workId: string;
  anio?: number | string | null;
  portada?: string | null;
  titulo: string;
  autor?: string | null;
  // "Lo he terminado". Va DENTRO del modal desde el 28-12-2026, con el resto
  // de botones de la portada.
  accion?: ReactNode;
}) {
  return (
    // `items-start` y no `items-center`: con el título a varias líneas, el
    // texto tiene que empezar arriba, a la altura del borde de la portada.
    <li className="flex items-start gap-3">
      <ModalLibro
        workId={workId}
        titulo={titulo}
        autor={autor}
        anio={anio}
        portada={portada}
        href={href}
        acciones={accion}
        disparador={
          <span className="flex items-start gap-3">
            <span className="flex-none">
              <PortadaGrande url={portada} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-[5px]">
              {/* `break-words` y no `truncate`: el título va entero, y uno
                  sin espacios (un ISBN, una URL pegada) no debe empujar la
                  fila. */}
              <span className="block break-words text-[13px] font-bold leading-4 text-[#2B2440]">
                {titulo}
              </span>
              <span className="block truncate text-[11px] leading-[13px] text-[#6B7280]">
                {autor || "Autor desconocido"}
              </span>
            </span>
          </span>
        }
      />
    </li>
  );
}
