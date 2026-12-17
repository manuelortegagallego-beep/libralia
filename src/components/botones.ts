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
export const BOTON_ACCION_LIBRO =
  "flex items-center gap-[4px] rounded-full border border-[#DAD2F8] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]";
