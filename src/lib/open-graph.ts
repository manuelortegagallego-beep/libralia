// Las etiquetas Open Graph de la ficha de un libro (26-12-2026).
//
// POR QUÉ EXISTE ESTO. Desde hoy la ficha de un libro se comparte por
// WhatsApp (CLAUDE.md §12). Sin Open Graph, lo que se pega en un chat es un
// enlace pelado: ni portada, ni título, ni autor. Nadie abre eso, así que el
// botón de compartir sería decoración.
//
// NO CHOCA CON §4.10 (no cachear lo que depende del usuario): el título, el
// autor y la portada de una obra son catálogo público —`works_select` es
// `using (true)`— y son iguales para todo el mundo. Esta metadata no mira la
// sesión ni la biblioteca de nadie. El cuerpo de la página sigue siendo
// dinámico.
//
// Y NO DESCARGAMOS NINGUNA PORTADA (§6): lo que viaja a WhatsApp es la URL de
// Google, igual que la que ya pinta el navegador en todos los listados.

// La portada de la vista previa es la MISMA que pinta la app, sin más
// tratamiento (27-12-2026). Hasta hoy aquí se subía a `zoom=3` (575 px) para
// que WhatsApp no la descartara, y eso tenía un fallo que nadie había visto:
// en los volúmenes de Google sin vista previa, subir el zoom devuelve la
// imagen gris de "image not available" en lugar de la cubierta — o sea que
// justo esos libros se compartían con un cartel. Ahora el tamaño lo decide
// `scripts/revisar-portadas.mjs`, que lo comprueba contra el servidor y lo
// guarda: lo normal son 300x421, que pasa el mínimo que piden los chats
// (300x200), y los que solo existen pequeños se comparten pequeños, que es la
// verdad. Ver `src/lib/portadas.ts`.
export { portadaNormalizada as portadaParaCompartir } from "./portadas";

/** La línea bajo el título en la vista previa: autor, año y editorial. */
export function subtituloDeLibro({
  autores,
  anio,
  editorial,
}: {
  autores: string[];
  anio?: number | null;
  editorial?: string | null;
}): string {
  const partes = [
    autores.length ? autores.join(", ") : null,
    anio ? String(anio) : null,
    editorial || null,
  ].filter(Boolean);

  // Sin ningún dato, algo hay que decir: un `og:description` vacío deja la
  // tarjeta del chat con el título flotando solo.
  return partes.length ? partes.join(" · ") : "Ficha del libro en Libbook";
}
