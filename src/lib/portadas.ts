// La URL de una portada, lista para pintarla (27-12-2026).
//
// LO QUE ESTO **NO** HACE, Y POR QUÉ IMPORTA: no toca el `zoom`. El tamaño de
// la portada se decide fuera, en `scripts/revisar-portadas.mjs`, y queda
// guardado en `editions.cover_url`. Aquí se pinta lo que hay.
//
// Se intentó al revés —subir a `zoom=2` al pintar, que son 300 px en vez de
// 128 y arregla de un golpe toda la app— y **rompía portadas**: en los
// volúmenes de Google sin vista previa, `zoom=2` devuelve su imagen gris de
// "image not available" en lugar de la cubierta. Medido sobre 14 portadas: 12
// servían el JPEG grande y 2 el cartel. Sustituir una portada buena por un
// cartel gris es peor que servirla pequeña, y desde el navegador no hay forma
// de saber cuál es cuál antes de pedirla. Por eso la comprobación se hace una
// vez, offline, y su resultado se guarda.
//
// Queda lo que sí se puede decidir sin preguntar a nadie:
//
//   - `http` -> `https`: muchas filas antiguas guardan la portada en claro, y
//     una imagen en claro dentro de una página `https` no la carga nadie.
//   - `edge=curl` -> `edge=none`: Google dibuja la esquina de la página
//     doblada. En una fila de 50 px ni se ve; en una portada de 104 o 300 se
//     come un trozo de la cubierta.
//
// NO DESCARGAMOS NINGUNA PORTADA (CLAUDE.md §6): esto reescribe una URL, y la
// imagen la sigue pidiendo el navegador al proveedor.

export function portadaNormalizada(url: string | null | undefined): string | null {
  if (!url) return null;

  let u = url.replace(/^http:\/\//i, "https://");

  // El dominio se mira sobre el HOSTNAME, no sobre la URL entera. Un
  // `/(^|\.)books\.google\./` sobre la cadena completa NO casa, porque antes
  // de `books` van `//`, y entonces esto no haría nada en silencio.
  let host: string;
  try {
    host = new URL(u).hostname.toLowerCase();
  } catch {
    // Una URL que ni se puede analizar se devuelve tal cual: será problema de
    // quien la guardó, no de aquí.
    return u;
  }

  if (/^books\.google(usercontent)?\.[a-z.]+$/.test(host)) {
    u = u.replace(/([?&])edge=curl/i, "$1edge=none");
  }

  return u;
}

// ───────────────────────────────────────────────────────────────────────────
// LAS PORTADAS SE SIRVEN POR NUESTRO DOMINIO (28-12-2026)
//
// Esto NO deroga el "no descargar portadas" de CLAUDE.md §6, que prohíbe
// bajarse el catálogo entero por lotes y guardarlo. Lo que hace `next/image`
// es otra cosa: la primera vez que ALGUIEN mira un libro, Vercel pide esa
// portada una vez, la guarda y la sirve ya convertida. No hay descarga masiva,
// no hay copia en nuestra base y `editions.cover_url` sigue guardando la URL
// del proveedor, que sigue siendo la única fuente.
//
// EL MOTIVO ESTÁ MEDIDO, y es que las cabeceras de caché de los proveedores
// son malas y no podemos cambiarlas:
//
//   - Google:       `private, max-age=86400`  (24 h)
//   - Open Library: `public,  max-age=10800`  ( 3 h)
//
// Y **ninguno de los dos manda `ETag` ni `Last-Modified`**, que es lo peor de
// todo: cuando caduca, el navegador no puede preguntar "¿ha cambiado?" y
// recibir un 304 vacío. Tiene que bajarse la imagen entera otra vez. Una
// portada no cambia NUNCA, así que es tiempo y datos tirados.
//
// Pesa además que **397 de las 518 portadas del catálogo (el 77 %) son de Open
// Library**, que es justo la peor de las dos: 3 h, sin ETag, 27-38 KB por
// imagen y dos redirecciones hasta `archive.org` por delante. Medido sobre
// Inicio: ~575 KB la primera vez y ~1,5 MB al día para quien abra la app por
// la mañana, por la tarde y por la noche.
//
// Con esto: una sola petición al proveedor por portada, guardada un año
// (`minimumCacheTTL`), servida en AVIF/WebP al tamaño que de verdad se pinta
// (~9 KB en vez de 30) y sin las dos redirecciones.
//
// EFECTO COLATERAL BUENO, Y HAY QUE DECIRLO EN `/privacidad`: el navegador de
// quien usa la app deja de conectarse a Google y a archive.org. Esa página
// dice hoy lo contrario, así que se corrige con este mismo cambio.
//
// LA LISTA DE ABAJO TIENE QUE IR A LA PAR CON `next.config.ts`, que la importa
// de aquí justamente para que no haya dos. Si una portada llega de un host que
// no está, `next/image` **lanza en tiempo de ejecución** y tumbaría la
// pantalla entera por una imagen: por eso `<ImagenPortada>` comprueba antes y
// cae a un <img> normal, que es lo que hacía toda la app hasta hoy.

export const HOSTS_PORTADA = [
  "books.google.com",
  "books.googleusercontent.com",
  "covers.openlibrary.org",
] as const;

/** ¿Podemos servir esta portada por `next/image` sin que reviente? */
export function portadaOptimizable(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return (HOSTS_PORTADA as readonly string[]).includes(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}
