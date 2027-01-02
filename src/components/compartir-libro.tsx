"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CerrarModal } from "./cerrar-modal";
import { IconoCompartirIOS, IconoCopiar, IconoWhatsapp } from "./iconos";
import { BOTON_FICHA_LILA, PULSABLE } from "./botones";

// "Compartir libro" (26-12-2026).
//
// El enlace y el mensaje los compone el SERVIDOR y llegan hechos, igual que
// en invitar-amigo.tsx: el dominio sale de la propia petición
// (src/lib/origen.ts, CLAUDE.md §11) y no se escribe a mano en ningún sitio.
//
// LO QUE DE VERDAD HACE QUE ESTO FUNCIONE NO ESTÁ AQUÍ, sino en el
// `generateMetadata` de la ficha: sin Open Graph, lo que se pega en un chat
// es un enlace pelado y nadie lo abre. Ver src/lib/open-graph.ts.
//
// SOBRE INSTAGRAM, QUE ES LO QUE SIEMPRE SE PREGUNTA. Instagram **no tiene
// URL de compartir web**, al revés que WhatsApp (`wa.me`). No se le puede
// poner un botón propio, y por eso no lo hay. Aparece dentro de la hoja
// nativa de `navigator.share()` si la app está instalada y acepta enlaces,
// pero eso lo deciden el sistema operativo y la propia Instagram, no
// nosotros: no se puede garantizar ni probar en automático. Lo mismo vale
// para Telegram, Signal o el correo.
//
// POR QUÉ WHATSAPP Y COPIAR SE PINTAN SIEMPRE, incluso habiendo hoja nativa:
// `navigator.share` no existe en Firefox de escritorio, y en el resto del
// escritorio abre un panel del sistema que mucha gente no reconoce. "Copiar
// enlace" es la salida que funciona en todas partes y la única que sirve
// para pegarlo donde uno quiera —un correo, una nota, Instagram a mano—.
// El enlace va además ESCRITO Y A LA VISTA por si el portapapeles falla, que
// es lo que ya se hacía al invitar a un amigo.
const sinSuscripcion = () => () => {};
const hayShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

// Desde el 31-12-2026 sirve también para compartir un perfil: lo único que
// cambia son los tres textos, porque el mecanismo —hoja nativa, WhatsApp,
// copiar y el enlace a la vista— es el mismo. Se generalizó en vez de
// escribir un segundo diálogo porque ya pasó con el de invitar a un amigo:
// dos copias del mismo <dialog> y solo una con el `m-auto` que lo centra.
export function CompartirLibro({
  titulo,
  enlace,
  mensaje,
  etiqueta = "Compartir libro",
  encabezado = "Compartir este libro",
  explicacion,
  children,
}: {
  titulo: string;
  enlace: string;
  etiqueta?: string;
  encabezado?: string;
  explicacion?: string;
  // Lo que se manda: título, autor y enlace, compuesto en el servidor.
  mensaje: string;
  // "Enviar a un contacto", que es un componente de servidor porque necesita
  // la lista de contactos. Si no hay sesión o no hay contactos, no viene nada.
  children?: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  // `navigator.share` solo se puede mirar en el navegador, nunca al
  // renderizar en el servidor: por eso el HTML inicial se pinta sin ese botón
  // y aparece al hidratar. Se lee con `useSyncExternalStore` y no con un
  // `setState` dentro de un `useEffect`, que es el mismo patrón de
  // `instalar-app.tsx`: lo que hay que mirar es externo a React y no cambia
  // solo, así que no hay nada a lo que suscribirse.
  const hayHojaNativa = useSyncExternalStore(sinSuscripcion, hayShare, () => false);
  const dialogo = useRef<HTMLDialogElement>(null);

  // <dialog> en modo modal: trae gratis el foco atrapado, el cierre con Esc y
  // el fondo inerte, que a mano habría que escribir y mantener.
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  // Cierra el diálogo al desmontar, por lo mismo que en `modal-libro.tsx`
  // (29-12-2026): un <dialog> que se va abierto sobrevive a una navegación de
  // cliente y **se queda en el top layer**, así que su `::backdrop` deja
  // inerte la pantalla de destino y allí no responde ningún botón. Aquí
  // importa porque dentro va "Enviar a un contacto", que es un enlace interno
  // a /mensajes/<usuario>, y porque los children los pone quien lo usa.
  useEffect(() => {
    const el = dialogo.current;
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2500);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje);
      setCopiado(true);
    } catch {
      // Sin portapapeles no se avisa de nada: el enlace está escrito justo
      // debajo y se puede seleccionar a mano.
    }
  }

  async function compartirNativo() {
    try {
      await navigator.share({ title: titulo, text: mensaje, url: enlace });
    } catch {
      // Cerrar la hoja sin elegir nada lanza AbortError. No es un fallo y no
      // hay nada que decirle al usuario.
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        // El estilo lo pone ./botones.ts, compartido con el de comprar que va
        // a su lado: los dos tienen que medir lo mismo y si cada uno llevara
        // sus propias medidas acabarían divergiendo.
        className={`${BOTON_FICHA_LILA} ${PULSABLE}`}
      >
        <IconoCompartirIOS />
        {etiqueta}
      </button>

      <dialog
        ref={dialogo}
        onClose={() => setAbierto(false)}
        aria-label={`Compartir ${titulo}`}
        // `m-auto` NO es decorativo y sin el el modal sale pegado arriba a la
        // izquierda (27-12-2026). El navegador centra un <dialog> abierto con
        // showModal() combinando `inset: 0` con `margin: auto` y `width/height:
        // fit-content`, pero Preflight de Tailwind pone `margin: 0` a TODO, asi
        // que mata ese `auto` y el centrado con el. Lo mismo lleva el modal de
        // invitar a un amigo, que es por lo que ese si salia centrado.
        //
        // `max-h` + `overflow-y-auto` por si la lista crece (la hoja nativa y
        // los contactos no siempre estan): un modal mas alto que la pantalla no
        // se podria cerrar en un movil.
        className="m-auto max-h-[90dvh] w-[min(92vw,360px)] overflow-y-auto rounded-[20px] border border-[#F3F4F6] p-0 backdrop:bg-black/40"
      >
        <div className="relative flex flex-col gap-[13px] p-[20px]">
          <CerrarModal onCerrar={() => setAbierto(false)} />
          <div className="flex flex-col gap-[4px] pr-[26px]">
            <h2 className="text-[17px] font-bold leading-[22px] text-[#2B2440]">
              {encabezado}
            </h2>
            <p className="text-xs leading-4 text-[#6B7280]">
              {explicacion ??
                `Quien reciba el enlace verá la ficha de «${titulo}», tenga cuenta o no.`}
            </p>
          </div>

          {/* El de dentro de Libbook va primero: es el único que no saca a
              nadie de la aplicación. */}
          {children}

          {hayHojaNativa && (
            <button
              type="button"
              onClick={compartirNativo}
              className={`${PULSABLE} inline-flex items-center justify-center gap-[6px] rounded-full bg-[#5B3FE0] px-4 py-[10px] text-xs font-semibold leading-[15px] text-white transition hover:bg-[#4B32C4]`}
            >
              <IconoCompartirIOS />
              Compartir en otra app
            </button>
          )}

          <a
            href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
            target="_blank"
            rel="noopener"
            className={`${PULSABLE} inline-flex items-center justify-center gap-[6px] rounded-full border border-[#DAD2F8] bg-white px-4 py-[10px] text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]`}
          >
            <IconoWhatsapp />
            Enviar por WhatsApp
          </a>

          <button
            type="button"
            onClick={copiar}
            className={`${PULSABLE} inline-flex items-center justify-center gap-[6px] rounded-full border border-[#DAD2F8] bg-white px-4 py-[10px] text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]`}
          >
            <IconoCopiar />
            {copiado ? "¡Copiado!" : "Copiar enlace"}
          </button>

          {/* A la vista por si el portapapeles no deja, y para que se vea a
              dónde lleva antes de mandarlo. */}
          <p className="break-all rounded-xl bg-[#FAFAFA] p-[10px] text-[11px] leading-[15px] text-[#6B7280]">
            {enlace}
          </p>
          <p aria-live="polite" className="sr-only">
            {copiado ? "Enlace copiado al portapapeles" : ""}
          </p>

          <button
            type="button"
            onClick={() => setAbierto(false)}
            className="text-xs font-semibold leading-[15px] text-[#6B7280] transition hover:text-[#2B2440]"
          >
            Ahora no
          </button>
        </div>
      </dialog>
    </>
  );
}
