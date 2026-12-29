"use client";

import { useEffect, useRef, useState } from "react";
import { obtenerSinopsis } from "@/lib/sinopsis-actions";

// La sinopsis que todavía no está guardada, pedida DESPUÉS de cargar la
// página y no durante (29-12-2026).
//
// POR QUÉ EXISTE. Hasta hoy la ficha llamaba a Google dentro del render, en
// `SinopsisObra`. El <Suspense> que la envuelve evitaba que retrasara el
// primer pintado, pero NO cierra el documento: la respuesta HTTP sigue
// abierta hasta que se resuelven todos sus boundaries. Medido en producción
// sobre un Pixel 7 con la CPU a un cuarto de velocidad, `doc_complete` caía
// siempre exactamente encima de la sinopsis: 388 ms en un caso, 1161 ms en
// otro, y hasta 6 s con Google lento. Durante todo ese rato el navegador
// sigue cargando y React no ha terminado de hidratar, así que "Compartir"
// —que es cliente, con <dialog> y navigator.share— no responde al toque.
// Al recargar, la sinopsis ya está en `works.description`, resuelve en 25 ms
// y todo va bien: justo el síntoma que se reportó desde la beta.
//
// ES EL PATRÓN QUE YA USABA EL MODAL, del que la ficha se había salido:
// `obtenerSinopsis` existe desde el 28-12-2026 y `modal-libro.tsx` la pide
// así. Aquí la petición va en un efecto y no en un manejador porque no hay
// gesto que esperar —se entra a la ficha a leer—, y el `setState` ocurre
// dentro del `.then()`, o sea asíncrono: lo que caza `eslint` es el síncrono.
//
// NO TOCA AUTORIZACIÓN. `works` es catálogo y se lee con
// `works_select using (true)` (§4.1); la acción exige sesión por la cuota de
// Google, no por privacidad, y eso no cambia. Ninguna política cambia.
export function SinopsisDiferida({ workId }: { workId: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  const pedida = useRef(false);

  useEffect(() => {
    // En desarrollo React monta dos veces (StrictMode) y serían dos llamadas
    // a Google por visita. El flag vive en un ref para que no provoque render.
    if (pedida.current) return;
    pedida.current = true;
    obtenerSinopsis(workId)
      .then(setTexto)
      .catch(() => {
        // Sin sinopsis se vive igual: la ficha tiene portada, autor, estado,
        // lecturas y acciones. Antes que un error por un texto de adorno,
        // nada: es exactamente lo que ya pasaba cuando Google no la tenía.
      });
  }, [workId]);

  if (!texto) return null;
  return <TextoSinopsis texto={texto} />;
}

// Compartido con el componente de servidor para que la sinopsis se pinte
// igual venga de la base o de Google, sin dos copias que puedan divergir.
export function TextoSinopsis({ texto }: { texto: string }) {
  return (
    <section className="flex flex-col gap-[7px]">
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">Sinopsis</h2>
      <p className="whitespace-pre-wrap text-[13px] leading-[19px] text-[#555064]">
        {texto}
      </p>
    </section>
  );
}
