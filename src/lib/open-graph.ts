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

// El tamaño que pedimos a Google para la vista previa de un chat.
//
// MEDIDO el 26-12-2026 sobre una portada real, no supuesto:
//
//   zoom=1 ->  128x179 (  9 KB)  <- lo que guardamos en `editions.cover_url`
//   zoom=2 ->  300x421 ( 16 KB)
//   zoom=3 ->  575x807 ( 45 KB)  <- el que se usa aquí
//   zoom=0 -> 1744x2449 (278 KB)
//
// `zoom=1` es lo que guarda el catálogo y vale para una fila de 50 px, pero
// WhatsApp y Telegram descartan o estiran una imagen tan pequeña. `zoom=0` es
// nítida y pesa 278 KB, que para una vista previa que nadie va a ampliar es
// tirar el ancho de banda de quien recibe el mensaje. `zoom=3` pasa de sobra
// el mínimo que piden (300x200) y cuesta 45 KB.
const ZOOM_PARA_COMPARTIR = "3";

/**
 * Convierte la portada guardada en una apta para la vista previa de un chat.
 *
 * Devuelve `null` si no hay portada: entonces no se pinta `og:image` y el
 * chat enseña solo título y texto, que es mejor que un hueco roto.
 */
export function portadaParaCompartir(url: string | null | undefined): string | null {
  if (!url) return null;

  // Google sirve la portada por `http` en muchas filas antiguas, y una imagen
  // en claro dentro de una página `https` no la carga nadie.
  let u = url.replace(/^http:\/\//i, "https://");

  // El dominio se mira sobre el HOSTNAME, no sobre la URL entera. Un
  // `/(^|\.)books\.google\./` sobre la cadena completa NO casa, porque antes
  // de `books` va `//`, y entonces esto no hacía nada en silencio: la
  // portada salía a 128 px. Cazado al mirar el HTML del `og:image`.
  let host: string;
  try {
    host = new URL(u).hostname.toLowerCase();
  } catch {
    // Una URL que ni siquiera se puede analizar se devuelve tal cual: será
    // problema de quien la guardó, no de aquí.
    return u;
  }

  if (/^books\.google(usercontent)?\.[a-z.]+$/.test(host)) {
    u = u.includes("zoom=")
      ? u.replace(/([?&])zoom=\d+/i, `$1zoom=${ZOOM_PARA_COMPARTIR}`)
      : `${u}${u.includes("?") ? "&" : "?"}zoom=${ZOOM_PARA_COMPARTIR}`;

    // `edge=curl` dibuja la esquina de la página doblada. En una fila de 50 px
    // ni se ve, pero a 575 px se come un trozo de la cubierta.
    u = u.replace(/([?&])edge=curl/i, "$1edge=none");
  }

  // Las de Open Library (`covers.openlibrary.org/...-L.jpg`) ya vienen
  // grandes y no entienden de `zoom`: se dejan como están.
  return u;
}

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
