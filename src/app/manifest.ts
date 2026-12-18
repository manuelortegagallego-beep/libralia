import type { MetadataRoute } from "next";

// Hace que Libralia se pueda instalar en la pantalla de inicio. El valor está
// ahí: en la beta se mide retención a 1 semana y a 1 mes (CLAUDE.md §8), y un
// enlace que llegó por WhatsApp se pierde en el historial, mientras que un
// icono se vuelve a tocar.
//
// Hay un service worker (`public/sw.js`), pero no cachea nada: está solo para
// que Chrome dispare `beforeinstallprompt` y la app pueda ofrecer "Instalar"
// en un botón propio. Lo que se instala desde aquí lo ofrece
// `src/components/instalar-app.tsx`. Ver §12 y la cabecera de `sw.js`.
//
// Este fichero no depende de quién mire, así que se genera una vez en el
// build y no roza la regla de no cachear respuestas por usuario.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Libralia",
    short_name: "Libralia",
    description: "Tu biblioteca personal de lecturas",
    lang: "es-ES",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // El melocotón de la bienvenida: es el fondo de la pantalla de arranque,
    // y el mismo que llevan los iconos, así que el icono no se recorta sobre
    // un cuadrado de otro color.
    background_color: "#FDEFE2",
    // La barra de estado, en cambio, va en blanco: casi todas las pantallas
    // son blancas y una franja de color encima se vería despegada.
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        // Android recorta el icono a círculo o a squircle: este lleva el
        // libro dentro del 80 % central para que no le corte los bordes.
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
