"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { PortadaGrande } from "./portada-grande";
import { BOTON_MODAL } from "./botones";
import { CerrarModal } from "./cerrar-modal";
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
// NO SUSTITUYE A LA FICHA, y la decisión es expresa: abajo del todo va el
// enlace a /libros/[id], donde siguen viviendo el estado, tus lecturas, la
// nota personal, compartir y "Lo que dicen otros lectores". El modal es para
// decidir; la ficha, para trabajar. Desde el 02-01-2027 ese enlace se llama
// "Ver ficha completa" si el libro no es tuyo y "Reseña y valoración" si lo
// es: sobre un libro que ya tienes, lo que queda por hacer allí es eso.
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
  enMiBiblioteca = false,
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
  // Si el libro YA ESTÁ en la biblioteca de quien mira (02-01-2027). Solo
  // cambia cómo se llama el pie del modal: "Ver ficha completa" invita a
  // conocer un libro que no tienes, y sobre uno que ya es tuyo lo que queda
  // por hacer allí es reseñarlo. Lo pasa cada pantalla porque es la única
  // que lo sabe; el modal no consulta nada.
  enMiBiblioteca?: boolean;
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

  // UN <dialog> ABIERTO SOBREVIVE A LA NAVEGACIÓN Y DEJA LA PÁGINA INERTE
  // (29-12-2026, reescrito el mismo día: ver abajo).
  //
  // "Ver ficha completa" es un <Link>, o sea navegación de cliente. Al salir
  // así desde dentro del modal, el <dialog> NO se cerraba: seguía con su
  // atributo `open` y, lo que importa, **seguía en el top layer**. Su
  // `::backdrop` cubre la pantalla entera, de modo que en la pantalla
  // siguiente NINGÚN botón responde al toque.
  //
  // MEDIDO en producción, buscador -> tarjeta -> "Ver ficha completa":
  //   en /buscar   dialogs=1 abiertos=1 modales=1  botón LIBRE
  //   en la ficha  dialogs=2 abiertos=1 modales=1  botón TAPADO por <html>
  // y "Compartir libro" de la ficha no respondía. Al volver atrás quedaban
  // dos diálogos y uno abierto encima: el "modal que se ve mal" al volver.
  // Son el mismo fallo visto por sus dos puntas, no dos.
  //
  // LO QUE HABÍA AQUÍ NO PODÍA FUNCIONAR, y se sustituye en vez de
  // silenciarse: un oyente de `pageshow`/`popstate` que reponía el top layer
  // **solo si** `el.open && !el.matches(":modal")`. Su propio comentario ya
  // admitía que al medirlo `:modal` seguía siendo `true`, así que la
  // condición no se cumplía nunca. La medición de arriba lo confirma
  // (`modales=1` en las tres pantallas). Además apuntaba a la causa
  // equivocada: no era la caché del navegador perdiendo el top layer, era
  // que nadie cerraba el diálogo.
  //
  // El cierre va en DOS sitios a propósito. El `onClick` del enlace cierra
  // antes de navegar, que es el camino conocido; y este efecto cierra al
  // desmontar, que cubre cualquier otra salida -- incluidos los enlaces que
  // vengan dentro de `acciones`, que los pone cada pantalla y este componente
  // no conoce. El elemento se captura al montar porque en la limpieza el ref
  // ya puede estar a null.
  useEffect(() => {
    const el = dialogo.current;
    return () => {
      if (el?.open) el.close();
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
        <div className="relative flex flex-col gap-[13px] px-[20px] pb-[18px] pt-[20px]">
          {/* LA «×» ARRIBA A LA DERECHA (02-01-2027), igual en los cuatro
              <dialog> de la app. Antes este llevaba un "Cerrar" en texto al
              pie, con el argumento de que el final es donde está el pulgar;
              pero el modal creció y el pie quedó detrás del botón de compra y
              del de la ficha, o sea detrás de dos cosas que no son cerrar.
              Arriba se encuentra sin leer nada. Esc y el fondo siguen
              cerrando, que es lo que da el <dialog>. */}
          <CerrarModal onCerrar={() => setAbierto(false)} />

          <div className="flex items-start gap-[13px] pr-[26px]">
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

          {/* Cierra ANTES de navegar: si no, el <dialog> se va abierto y en el
              top layer, y su `::backdrop` deja muerta la ficha de destino
              (ver el efecto de arriba). Se cierra de forma imperativa y no
              solo con `setAbierto(false)` porque ese estado se aplica en el
              render siguiente, que puede no llegar antes de la navegación. */}
          <Link
            href={href}
            className={BOTON_MODAL}
            onClick={() => {
              dialogo.current?.close();
              setAbierto(false);
            }}
          >
            {enMiBiblioteca ? "Reseña y valoración" : "Ver ficha completa"}
          </Link>
        </div>
      </dialog>
    </>
  );
}
