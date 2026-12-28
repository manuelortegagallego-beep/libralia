import type { NextConfig } from "next";
import { HOSTS_PORTADA } from "./src/lib/portadas";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,

  // Las portadas del catálogo se sirven por nuestro dominio (28-12-2026). El
  // porqué, medido, está en `src/lib/portadas.ts`; aquí van solo los números.
  images: {
    // UN AÑO. Es lo que decide cuánto guarda Vercel la imagen ya convertida, y
    // es el motivo entero del cambio: los proveedores dan 3 y 24 horas y no
    // mandan ETag, así que al caducar se vuelven a bajar ENTERAS. Una portada
    // no cambia nunca. Y cuando de verdad cambia —el script de revisión sube
    // una de `zoom=1` a `zoom=2`— cambia también la URL, así que la entrada
    // nueva nace sola y no hay nada que invalidar.
    minimumCacheTTL: 31_536_000,

    // Cuatro anchos en vez de los ocho de serie. Vercel cobra por
    // TRANSFORMACIÓN distinta (plan Hobby: 5.000/mes), así que cada ancho de
    // más es una copia de más de cada portada. Con estos, los tres tamaños que
    // pinta la app —50 px en las listas, 88 en la ficha y 104 en los
    // carruseles— caen en 64/128/256, y a 2x todos en 128/256. El 384 se
    // queda por la ilustración de las pantallas sin sesión, que mide 312: sin
    // él saltaría a `deviceSizes` y pediría 640 px para pintar 312.
    imageSizes: [64, 128, 256, 384],

    remotePatterns: HOSTS_PORTADA.map((hostname) => ({
      protocol: "https" as const,
      hostname,
    })),
  },

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
