// Los botones de "llevarme este libro" (17-12-2026).
//
// Son los que salen al pie de una tarjeta de Actividad, en la estantería de
// un contacto, en "Sus lecturas" y en "Estás leyendo": "Lo he leído", "Me lo
// apunto" y "Lo he terminado". Hacen cosas distintas pero son el mismo tipo
// de acción y compiten por el mismo sitio, así que van iguales.
//
// Estaban copiados en cuatro ficheros y ya habían divergido: en la
// estantería de un contacto "Me lo apunto" había heredado el morado sólido
// del viejo "+ Añadir", así que la misma acción se pintaba de dos maneras
// según la pantalla, y la más llamativa era la de la pantalla donde menos
// importaba. Aquí hay un solo sitio para que no vuelva a pasar.
//
// Es una píldora de contorno lila (CLAUDE.md §12, botón secundario): el
// morado sólido está reservado a la acción principal de una pantalla, y
// ninguno de estos lo es — en Actividad vas a leer lo de tus contactos, no a
// llenar tu biblioteca.
//
// Van siempre a la derecha de la fila y en vertical (18-12-2026), de modo que
// la columna del medio —portada, titulo, autor— se lee igual tenga la fila
// botones o no. `whitespace-nowrap` porque esa columna es estrecha a 390 px y
// "Lo he terminado" se partia en dos lineas.
//
// El hundido al pulsar y la rueda de espera NO estan aqui: los ponen
// `BotonEnvio` y `EnlaceAccion` (src/components/boton-accion.tsx), que son los
// que saben si la accion sigue en marcha.
export const BOTON_ACCION_LIBRO =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#DAD2F8] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:bg-[#EDE7FB]";


// El hundido al pulsar (18-12-2026). Es la única señal que llega ANTES de que
// conteste el servidor, así que la llevan todos los botones de acción, tengan
// o no rueda de espera. `relative` está aquí porque la rueda de `BotonEnvio` y
// `EnlaceAccion` se pinta en posición absoluta sobre el texto.
// EL HUNDIDO AL PULSAR, SIN TOCAR `position` (02-01-2027).
//
// `PULSABLE` lleva `relative` porque casi todos los botones que lo usan
// necesitan un ancestro posicionado para la rueda de "estoy trabajando"
// (§12, `BotonEnvio`). Pero eso lo hace VENENOSO para un botón que quiera
// ser `absolute`: las dos clases fijan `position`, y cuál gana NO lo decide
// el orden en el atributo `class` sino el orden en la hoja de Tailwind, donde
// `relative` va después de `absolute`. O sea que `${PULSABLE} absolute` es
// `relative`, en silencio.
//
// Pasó de verdad: la «×» de cerrar un modal se quedó arriba a la IZQUIERDA en
// los cuatro diálogos, y ni tsc ni eslint dicen nada porque el string de
// clases es válido. Lo cazó una medida de `boundingBox` en `smoke64`.
export const HUNDIDO =
  "transition active:scale-[0.97] disabled:cursor-not-allowed";

export const PULSABLE = `relative ${HUNDIDO}`;


// Los dos botones de la cabecera de la ficha: "Compartir libro" y "Cómpralo"
// (27-12-2026). Van EN PARALELO, no apilados, porque son la cabecera de una
// pantalla que se lee de un vistazo —y desde el 26-12 es además la página que
// abre alguien SIN cuenta al recibir el enlace, para quien son las dos únicas
// acciones que existen—. En columna ocupaban dos filas enteras y empujaban el
// contenido hacia abajo.
//
// Miden lo mismo porque los dos llevan `flex-1` (`flex: 1 1 0%`), así que el
// ancho no depende de lo largo que sea su texto, y porque el `align-self` de
// un hijo de flex es `stretch`: si uno parte en dos líneas, el otro crece con
// él. SIN `whitespace-nowrap`, al revés que BOTON_ACCION_LIBRO: aquí la
// columna es la mitad de la pantalla y vale más una segunda línea que un
// desbordamiento.
//
// El `flex-1` también resuelve solo el caso de que no haya botón de compra
// —`BotonComprar` devuelve null sin ISBN ni título (CLAUDE.md §7)—: el que
// queda ocupa el ancho entero sin que nadie tenga que ramificar.
const BOTON_FICHA =
  "inline-flex flex-1 items-center justify-center gap-[6px] rounded-full border border-[#DAD2F8] px-3 py-[10px] text-center text-xs font-semibold leading-[15px] text-[#5B3FE0]";

// El lila de fondo es el de los chips activos y el de "Volver a leer"
// (CLAUDE.md §12). Se lo lleva COMPARTIR, no comprar, y no es indiferente:
// §7 dice que la comisión no decide qué se enseña ni en qué orden, y darle al
// enlace de Amazon más peso visual que a la acción de la casa sería
// exactamente eso. Ninguno es morado sólido: ese se reserva a la acción
// principal de la pantalla, que aquí es el estado del libro.
export const BOTON_FICHA_LILA = `${BOTON_FICHA} bg-[#EDE7FB] hover:bg-[#DAD2F8]`;
export const BOTON_FICHA_BLANCO = `${BOTON_FICHA} bg-white hover:bg-[#EDE7FB]`;


// Los mismos botones, dentro de una tarjeta del carrusel de Inicio
// (27-12-2026). No es una variante decorativa de BOTON_ACCION_LIBRO: allí los
// botones van a la derecha de una fila y se ajustan a su texto, aquí van
// apilados bajo una portada de 104 px y tienen que medir TODOS lo mismo, los
// haya uno o dos y diga lo que diga cada uno. De ahí `w-full` y la altura
// fija: sin ella, "Lo he leído" y "Me lo apunto" se pintarían con alturas
// distintas en cuanto uno partiera de línea.
//
// 10 px y no 11 porque "Me lo apunto" a 11 px no cabe en 104, y antes que
// recortar el texto de un botón se baja un punto la letra.
const BOTON_CHICO =
  "flex h-[26px] items-center justify-center whitespace-nowrap rounded-full border border-[#DAD2F8] px-[6px] text-[10px] font-semibold leading-[13px] text-[#5B3FE0] hover:bg-[#EDE7FB]";

export const BOTON_TARJETA = `${BOTON_CHICO} w-full`;

// PARA DOS EN PARALELO (Actividad) se usa el mismo BOTON_TARJETA dentro de un
// `grid grid-cols-2`, no una variante del botón. `flex-1` NO vale aquí y está
// medido: con `flex: 1 1 0%` el `min-width: auto` de un hijo de flex impide
// encoger por debajo de su contenido, así que los dos salían a 108 y 94 px en
// vez de a 100 y 100. Tailwind genera `repeat(2, minmax(0, 1fr))`, y ese
// `minmax(0, ...)` es justo lo que ignora el ancho del texto y parte el hueco
// por la mitad exacta.


// Los botones del modal de un libro (28-12-2026). Van apilados y a lo ancho
// del modal, que mide bastante más que una tarjeta, así que aquí no hay que
// apretar la letra: 12 px y la altura cómoda de un botón que se pulsa con el
// pulgar.
//
// Son el mismo rango que BOTON_ACCION_LIBRO —píldora de contorno lila, no
// morado sólido— porque siguen sin ser la acción principal de la pantalla:
// el modal se abre para decidir, y decidir incluye cerrarlo.
const BOTON_MODAL_BASE =
  "flex w-full items-center justify-center gap-[6px] rounded-full border border-[#DAD2F8] px-4 py-[11px] text-center text-[12px] font-semibold leading-[15px] text-[#5B3FE0]";

export const BOTON_MODAL = `${BOTON_MODAL_BASE} bg-white hover:bg-[#EDE7FB]`;

// EL BOTÓN DE COMPRA, EN MORADO SÓLIDO, por decisión expresa y repetida del
// 28-12-2026: el lila pálido (`#EDE7FB`) se pidió primero y, visto en
// pantalla, no se distinguía del blanco. Es el morado de la marca, el mismo
// de "Invitar a mis amigos" y del botón de WhatsApp de ese modal.
//
// OJO CON §7, y queda dicho: "la comisión no decide qué se enseña ni en qué
// orden". El morado sólido está reservado a la acción principal de una
// pantalla, y esto lo convierte en la más llamativa del modal, por encima de
// "Lo he leído" y "Me lo apunto", que son las de la casa. Se avisó dos veces
// y se mantuvo la decisión. Lo que NO cambia: el enlace se sigue generando
// sobre el libro que el usuario ya eligió, no hay libros promocionados, y la
// afiliación se declara en las cuatro páginas legales y bajo el botón.
export const BOTON_MODAL_COMPRA = `${BOTON_MODAL_BASE} border-[#5B3FE0] bg-[#5B3FE0] text-white hover:bg-[#4B32C4]`;


// SEGUIR / SIGUIENDO (31-12-2026). Son el mismo botón en dos estados, y la
// diferencia de color dice cuál de los dos: contorno lila (BOTON_ACCION_LIBRO
// y los de arriba) cuando el botón HACE algo nuevo —"Seguir"—, y contorno gris
// cuando solo informa de lo que ya hay y sirve para deshacerlo —"Siguiendo",
// "Solicitado"—.
//
// No es decoración: en una lista de veinte personas, la mitad seguidas, veinte
// píldoras lilas idénticas no dicen en cuáles queda algo por hacer. El gris es
// el mismo `#F3F4F6` de los bordes y separadores de toda la app (§12).
export const BOTON_SEGUIR =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#DAD2F8] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:bg-[#EDE7FB]";

export const BOTON_SIGUIENDO =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#F3F4F6] bg-[#FAFAFA] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#6B7280] hover:bg-[#F3F4F6]";


// LOS CUATRO ESTADOS, EN REJILLA DE DOS (02-01-2027). Antes eran cuatro
// píldoras apiladas a lo ancho del modal, y con el botón de compra y los dos
// del pie sumaban SEIS botones en columna: una lista que hay que leer entera
// para elegir. En 2×2 con su icono se reconocen de un vistazo y ocupan la
// mitad de alto.
//
// Los iconos son los que ya tenemos (`iconos.tsx`, SVG de línea inline, sin
// librería — §12), no un juego nuevo: check para lo leído, libro abierto para
// lo que se está leyendo, reloj para lo pendiente y corazón para lo apuntado,
// que son los mismos que usa el resto de la app para esas cuatro ideas.
//
// Contorno gris y no lila, al revés que BOTON_MODAL: cuatro píldoras lilas
// iguales no dicen cuál elegir, y el lila se reserva aquí al botón de compra.
export const BOTON_ESTADO =
  "flex h-full w-full flex-col items-center justify-center gap-[5px] rounded-[14px] border border-[#F3F4F6] bg-white px-[6px] py-[10px] text-center text-[11px] font-semibold leading-[14px] text-[#6B7280] hover:border-[#DAD2F8] hover:bg-[#FAFAFA] hover:text-[#5B3FE0]";

export const REJILLA_ESTADOS = "grid grid-cols-2 gap-[7px]";
