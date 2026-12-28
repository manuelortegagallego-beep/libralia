import { IconoLibro } from "./iconos";
import { ImagenPortada } from "./imagen-portada";

// Vive en su propio fichero, y no dentro de tarjeta-libro.tsx, para romper un
// ciclo de imports: la tarjeta monta el modal y el modal pinta esta portada.
// Node lo resolvía, pero un ciclo entre dos componentes es una trampa que se
// cobra en el primer refactor.

// El hueco lila va SIEMPRE, y la portada encima si la hay. No es lo mismo que
// en <PortadaLibro>, que elige uno u otro, y la diferencia importa: el
// catálogo guarda URLs de Google que a veces ya no sirven, y entonces el <img>
// no pinta nada. A 50x70 eso era un hueco que no se notaba; a 104x146 es un
// rectángulo blanco en mitad del carrusel. Así, si la imagen no llega, debajo
// queda el mismo icono que cuando no hay portada — y sin JavaScript, que para
// un `onError` habría que convertir la tarjeta en componente de cliente.
export function PortadaGrande({
  url,
  // Por defecto mide 104x146 fijo, que es lo que necesitan el carrusel, la
  // tarjeta de Actividad y <FilaDestacada>. En una REJILLA el ancho lo manda
  // la columna, así que ahí se pasa `aspect-[104/146] w-full` y la portada
  // crece con ella sin deformarse.
  className = "h-[146px] w-[104px]",
}: {
  url?: string | null;
  className?: string;
}) {
  return (
    // <span> y no <div>, a propósito: la tarjeta entera va dentro de un
    // <button> cuando lleva modal, y un <div> dentro de un <button> es HTML
    // inválido. Las clases ya traen `flex`, que gana sobre el `inline` de
    // serie, así que se pinta exactamente igual en todos los sitios.
    <span
      className={`relative flex items-center justify-center overflow-hidden rounded-[8px] bg-[#EDE7FB] text-[#5B3FE0] ${className}`}
    >
      <IconoLibro className="h-8 w-8" />
      {url && (
        <ImagenPortada
          url={url}
          ancho={104}
          alto={146}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  );
}
