"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { PortadaGrande } from "./portada-grande";
import { BOTON_MODAL } from "./botones";
import { BotonComprar } from "./boton-comprar";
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
// foco atrapado, el cierre con Esc y el fondo inerte. Pero AQUÍ EL CENTRADO
// ES NUESTRO, no el del navegador: ver la clase del <dialog> más abajo.
// `max-h-[88dvh]` y `overflow-y-auto` porque la pila de acciones crece y un
// modal más alto que la pantalla no se puede cerrar en un móvil.
export function ModalLibro({
  workId,
  titulo,
  autor,
  anio,
  portada,
  isbn13,
  textoCompra = "Cómpralo en Amazon",
  href,
  disparador,
  acciones,
}: {
  // Opcional porque un resultado de Google todavía no es una obra nuestra
  // (29-12-2026): entonces no hay sinopsis que pedir ni id con el que
  // etiquetar el diálogo, y las acciones son las que dé la pantalla.
  workId?: string | null;
  titulo: string;
  autor?: string | null;
  anio?: number | string | null;
  portada?: string | null;
  // Para afinar el enlace de compra. Sin él se busca por título y autor, que
  // no es un caso raro: Google no devuelve ISBN-13 para todos los volúmenes
  // (CLAUDE.md §6).
  isbn13?: string | null;
  // "Regálatelo" en tu lista de deseos, "Regálaselo" en la de un contacto,
  // "Cómpralo en Amazon" en el resto.
  textoCompra?: string;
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
  // `useId` y no el id de la obra: un resultado de Google todavía no tiene
  // obra, y dos diálogos etiquetados por el mismo id no son válidos.
  const idTitulo = useId();

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  // VOLVER ATRÁS DESDE LA FICHA DEVOLVÍA UN MODAL ROTO (29-12-2026).
  //
  // Se abre el modal de un libro, se entra en "Ver ficha completa" y se pulsa
  // atrás: la página vuelve de la caché del navegador con el DOM tal y como
  // estaba —el <dialog> sigue con su atributo `open`—, pero **sin el top
  // layer**, que no siempre se restaura. Y el top layer es justo lo que hacía
  // las tres cosas que se perdían: pintar el `::backdrop` gris, poner el
  // modal por encima de todo sin depender del z-index, y dejar inerte lo de
  // detrás. Sin él, las portadas de las tarjetas siguientes se montan encima.
  //
  // El arreglo es **reponerlo**: cerrar y volver a abrir en modo modal, que
  // es lo único que mete un <dialog> en el top layer. Y la condición no es
  // "venía de la caché" sino el síntoma en sí —`open` pero no `:modal`—,
  // porque es exactamente lo que hay que arreglar y no depende de por qué
  // haya pasado.
  //
  // OJO: NO SE REPRODUJO EN CHROMIUM. Se midió con el arreglo desactivado y
  // el modal volvía bien (`:modal` seguía siendo true), así que esto está
  // escrito sobre los síntomas descritos desde un navegador real —sin fondo
  // gris y con las portadas por encima—, que son los de un <dialog> fuera del
  // top layer y no admiten otra lectura. No hace daño donde no hace falta:
  // si el diálogo ya está en el top layer, no toca nada.
  useEffect(() => {
    function reponer() {
      const el = dialogo.current;
      if (el?.open && !el.matches(":modal")) {
        el.close();
        el.showModal();
      }
    }
    addEventListener("pageshow", reponer);
    addEventListener("popstate", reponer);
    return () => {
      removeEventListener("pageshow", reponer);
      removeEventListener("popstate", reponer);
    };
  }, []);

  // La sinopsis se pide AL PULSAR y una sola vez. Pedirla al montar la lista
  // serían nueve llamadas por cada una que alguien lee.
  //
  // Va en el manejador y no en un `useEffect`, que fue el primer intento: un
  // `setState` síncrono dentro de un efecto encadena renders y lo caza
  // `eslint` (react-hooks). Abrir es un gesto del usuario, no una
  // sincronización con nada de fuera, así que su sitio es este.
  function abrir() {
    setAbierto(true);
    if (!workId || pedida) return;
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
        aria-labelledby={idTitulo}
        // CENTRADO EXPLÍCITO, no el del navegador (28-12-2026). El `m-auto`
        // de los otros dos modales se apoya en que el UA deja `inset: 0` y
        // `height: fit-content`, y eso deja de centrar en vertical en cuanto
        // el contenido se acerca al tope de altura: entonces el modal se
        // apoya arriba y parece descolocado. Con `top-1/2` + `-translate-y-1/2`
        // el centro del modal está siempre en el centro de la pantalla, mida
        // lo que mida.
        className="fixed left-1/2 top-1/2 m-0 max-h-[88dvh] w-[calc(100%-44px)] max-w-[340px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[22px] p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-[13px] px-[20px] pb-[18px] pt-[20px]">
          <div className="flex items-start gap-[13px]">
            <PortadaGrande url={portada} />
            <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
              <h2
                id={idTitulo}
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

          <div className="flex flex-col gap-[7px]">
            {acciones}
            {/* SIEMPRE, no solo en una lista de deseos (28-12-2026, decisión
                expresa). Antes salía en "Los quiero" y en "Los quiere" de un
                contacto, con el argumento de que en el resto ya tienes el
                libro; pero el modal se abre también sobre libros que no son
                tuyos —Actividad, Recomendado, Libros de la semana— y ahí
                comprarlo es justo el paso siguiente.

                `BotonComprar` devuelve null si no hay ni ISBN ni título, así
                que esto no deja un hueco (§7). */}
            <BotonComprar
              datos={{ isbn13, titulo, autor }}
              texto={textoCompra}
              variante="modal"
            />
          </div>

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
