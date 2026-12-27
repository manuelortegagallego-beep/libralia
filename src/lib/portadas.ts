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
