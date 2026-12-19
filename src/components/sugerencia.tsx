import { FilaLibro } from "./fila-libro";
import { BOTON_ACCION_LIBRO } from "./botones";
import { BotonEnvio, EnlaceAccion } from "./boton-accion";
import { actualizarEstado } from "@/lib/libros-actions";
import type { Sugerencia } from "@/lib/sugerencias";

// Una fila de "Recomendado para ti". La pintan Inicio y Mi perfil, así que
// vive aquí y no en una de las dos (18-12-2026).
//
// El marco NO lo pone este componente, igual que en <FilaLibro>: Inicio usa
// una tarjeta por fila y Mi perfil una sola tarjeta con separadores
// (CLAUDE.md §12). Lo que se comparte es lo de dentro.
//
// Los dos botones NO avisan a nadie: detrás de una recomendación no hay un
// evento de nadie, solo tu propia estantería (§4.15).
export function FilaSugerencia({
  libro,
  volver,
}: {
  libro: Sugerencia;
  // A dónde devolver tras guardar: la pantalla que la pinta.
  volver: string;
}) {
  return (
    <FilaLibro
      href={`/libros/${libro.workId}`}
      portada={libro.portada}
      titulo={libro.titulo}
      autor={libro.autor}
      extra={
        <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
          {libro.motivo}
        </p>
      }
      acciones={
        <>
          <EnlaceAccion
            href={`/libros/${libro.workId}/leido?volver=${encodeURIComponent(volver)}`}
            aria-label={`He leído «${libro.titulo}»`}
            className={BOTON_ACCION_LIBRO}
          >
            Lo he leído
          </EnlaceAccion>
          <form action={actualizarEstado.bind(null, libro.workId)}>
            <input type="hidden" name="estado" value="lo_quiero" />
            <input type="hidden" name="volver" value={volver} />
            <BotonEnvio className={BOTON_ACCION_LIBRO}>Me lo apunto</BotonEnvio>
          </form>
        </>
      }
    />
  );
}
