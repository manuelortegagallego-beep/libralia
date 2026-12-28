"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PortadaGrande } from "./portada-grande";
import { BOTON_MODAL } from "./botones";
import { obtenerSinopsis } from "@/lib/sinopsis-actions";

// El modal de un libro (28-12-2026).
//
// POR QUÉ EXISTE. Las tarjetas llevaban sus acciones debajo de la portada
// —"Lo he leído", "Me lo apunto", "Regálaselo"—, apiladas en 104 px, y en una
// rejilla de nueve libros eso son dieciocho botones en pantalla: pesado de
// mirar y difícil de acertar con el pulgar. Ahora la tarjeta solo enseña el
// libro, y al pulsarla se abre esto con las acciones que correspondan.
//
// NO SUSTITUYE A LA FICHA, y la decisión es expresa: abajo del todo va "Ver
// ficha completa", que lleva a /libros/[id], donde siguen viviendo el estado,
// tus lecturas, la nota personal, compartir y "Lo que dicen tus contactos".
// El modal es para decidir; la ficha, para trabajar.
//
// UN <dialog> EN MODO MODAL, como el de invitar a un amigo: trae gratis el
// foco atrapado, el cierre con Esc y el fondo inerte. Y lleva `m-auto`, que
// no es decorativo: el navegador centra un modal combinando `inset: 0` con
// `margin: auto`, y Preflight de Tailwind pone `margin: 0` a todo y mata ese
// `auto` (CLAUDE.md §12, pasó con el modal de compartir). `max-h-[90dvh]` y
// `overflow-y-auto` porque la pila de acciones crece y un modal más alto que
// la pantalla no se puede cerrar en un móvil.
export function ModalLibro({
  workId,
  titulo,
  autor,
  anio,
  portada,
  href,
  disparador,
  acciones,
}: {
  workId: string;
  titulo: string;
  autor?: string | null;
  anio?: number | string | null;
  portada?: string | null;
  // La ficha completa, a donde lleva el pie del modal.
  href: string;
  // Lo que se pinta en la lista y abre el modal al pulsarlo: la tarjeta
  // entera, ya montada en el servidor.
  disparador: ReactNode;
  // Los botones, montados en el servidor porque llevan acciones de servidor
  // dentro. El modal no decide cuáles son: eso lo sabe cada pantalla.
  acciones?: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const [sinopsis, setSinopsis] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [pedida, setPedida] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  // La sinopsis se pide AL PULSAR y una sola vez. Pedirla al montar la lista
  // serían nueve llamadas por cada una que alguien lee.
  //
  // Va en el manejador y no en un `useEffect`, que fue el primer intento: un
  // `setState` síncrono dentro de un efecto encadena renders y lo caza
  // `eslint` (react-hooks). Abrir es un gesto del usuario, no una
  // sincronización con nada de fuera, así que su sitio es este.
  function abrir() {
    setAbierto(true);
    if (pedida) return;
    setPedida(true);
    setPidiendo(true);
    obtenerSinopsis(workId)
      .then(setSinopsis)
      .catch(() => {
        // Sin sinopsis se vive igual: el modal se queda con portada, autor,
        // año y acciones, que es lo que de verdad hace falta para decidir.
      })
      .finally(() => setPidiendo(false));
  }

  return (
    <>
      {/* El disparador es un <button> y no un <a>: lo que hace es abrir algo
          en esta misma página, no navegar. `text-left` porque dentro va el
          texto de la tarjeta, que se lee alineado a la izquierda. */}
      <button
        type="button"
        onClick={abrir}
        className="w-full text-left transition active:scale-[0.98] hover:opacity-80"
        aria-haspopup="dialog"
        aria-label={`Abrir «${titulo}»`}
      >
        {disparador}
      </button>

      <dialog
        ref={dialogo}
        onClose={() => setAbierto(false)}
        aria-labelledby={`modal-libro-${workId}`}
        className="m-auto max-h-[90dvh] w-[calc(100%-44px)] max-w-[340px] overflow-y-auto rounded-[22px] p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-[13px] px-[20px] pb-[18px] pt-[20px]">
          <div className="flex items-start gap-[13px]">
            <PortadaGrande url={portada} />
            <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
              <h2
                id={`modal-libro-${workId}`}
                className="break-words text-[15px] font-bold leading-[19px] text-[#2B2440]"
              >
                {titulo}
              </h2>
              <p className="text-[12px] leading-[15px] text-[#6B7280]">
                {autor || "Autor desconocido"}
              </p>
              {anio && (
                <p className="text-[11px] leading-[14px] text-[#6B7280]">{anio}</p>
              )}
            </div>
          </div>

          {/* La sinopsis se recorta: entera puede ser media pantalla, y para
              leerla del todo está la ficha. Sin ella, el modal no deja hueco. */}
          {pidiendo ? (
            <p className="text-[11px] leading-[15px] text-[#6B7280]">Cargando la sinopsis…</p>
          ) : sinopsis ? (
            <p className="line-clamp-[8] whitespace-pre-wrap text-[11px] leading-[15px] text-[#555064]">
              {sinopsis}
            </p>
          ) : null}

          {acciones && <div className="flex flex-col gap-[7px]">{acciones}</div>}

          <Link href={href} className={BOTON_MODAL}>
            Ver ficha completa
          </Link>

          {/* "Cerrar" en texto y no una «×» en la esquina: en un modal que se
              lee de arriba abajo, el final es donde está el pulgar. Esc y el
              fondo también cierran, que es lo que da el <dialog>. */}
          <button
            type="button"
            onClick={() => setAbierto(false)}
            className="text-[12px] font-semibold leading-[15px] text-[#6B7280] transition hover:text-[#2B2440]"
          >
            Cerrar
          </button>
        </div>
      </dialog>
    </>
  );
}
