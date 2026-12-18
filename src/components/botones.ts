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
export const PULSABLE =
  "relative transition active:scale-[0.97] disabled:cursor-not-allowed";
