import Image from "next/image";
import { portadaNormalizada, portadaOptimizable } from "@/lib/portadas";

// La portada de un libro, servida por nuestro dominio (28-12-2026).
//
// Único sitio de la app que pinta la cubierta de un libro: lo usan las filas
// de lista (50x70), las tarjetas de carrusel (104x146), la ficha y la vista
// previa de catálogo (88x124) y la confirmación del escáner de ISBN (128x192).
// El motivo del cambio —las cabeceras de caché de los proveedores, medidas— y
// por qué esto NO es el "no descargar portadas" de CLAUDE.md §6 están en
// `src/lib/portadas.ts`.
//
// `ancho` y `alto` son los píxeles CSS a los que se pinta de verdad, y de ahí
// sale el `srcset`: con los `imageSizes` de `next.config.ts` los tres tamaños
// de la app caen en 64/128/256, así que una portada se convierte dos veces como
// mucho y no una por pantalla. Las clases mandan sobre esas medidas, que es lo
// que deja a la tarjeta pintarla en `absolute inset-0 h-full w-full`.
//
// LA RAMA DEL <img> NO ES DECORATIVA. Si la URL viene de un host que no está
// en `remotePatterns`, `next/image` **lanza en tiempo de ejecución**: una
// portada de un proveedor nuevo tumbaría la pantalla entera. Así, en el peor
// caso, se pinta como se pintaba toda la app hasta hoy.
export function ImagenPortada({
  url,
  ancho,
  alto,
  className,
}: {
  url: string | null | undefined;
  ancho: number;
  alto: number;
  className?: string;
}) {
  const src = portadaNormalizada(url);
  if (!src) return null;

  if (!portadaOptimizable(src)) {
    // eslint-disable-next-line @next/next/no-img-element -- host no previsto: ver arriba.
    return <img src={src} alt="" className={className} />;
  }

  return <Image src={src} alt="" width={ancho} height={alto} className={className} />;
}
