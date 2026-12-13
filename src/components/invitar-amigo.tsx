"use client";

import { useEffect, useRef, useState } from "react";
import { IconoCopiar, IconoInvitar, IconoWhatsapp } from "./iconos";

// Botón "Invita a un amigo" + su modal. El enlace y el mensaje los calcula el
// servidor (el dominio sale de la petición, CLAUDE.md §11) y llegan hechos.
export function InvitarAmigo({
  enlace,
  mensaje,
  variante = "secundario",
}: {
  enlace: string;
  mensaje: string;
  variante?: "secundario" | "principal";
}) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);

  // <dialog> en modo modal: trae gratis el foco atrapado, el cierre con Esc y
  // el fondo inerte, que a mano habría que escribir y mantener.
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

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
      // El portapapeles no está disponible (navegador viejo, o la página no
      // va por https). El enlace se queda a la vista para copiarlo a mano.
      setCopiado(false);
    }
  }

  const clases =
    variante === "principal"
      ? "flex w-full items-center justify-center gap-2 rounded-full bg-[#5B3FE0] px-4 py-[10px] text-[13px] font-semibold leading-4 text-white transition hover:bg-[#4B32C4]"
      : "flex w-fit items-center gap-2 rounded-full border border-[#DAD2F8] px-[13px] py-[9px] text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]";

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={clases}>
        <IconoInvitar />
        Invita a un amigo
      </button>

      <dialog
        ref={dialogo}
        onClose={() => setAbierto(false)}
        aria-labelledby="invitar-titulo"
        className="m-auto w-[calc(100%-44px)] max-w-sm rounded-2xl p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-[13px] p-[18px]">
          <h2 id="invitar-titulo" className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
            Invita a un amigo
          </h2>
          <p className="text-[13px] leading-[18px] text-[#555064]">
            Quien abra tu enlace podrá crear su cuenta, y al terminar te
            llegará su solicitud de contacto.
          </p>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 py-[11px] text-[13px] font-semibold leading-4 text-white transition hover:brightness-95"
          >
            <IconoWhatsapp />
            Enviar por WhatsApp
          </a>

          <button
            type="button"
            onClick={copiar}
            className="flex items-center justify-center gap-2 rounded-full border border-[#DAD2F8] px-4 py-[11px] text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
          >
            <IconoCopiar />
            {copiado ? "¡Copiado!" : "Copiar enlace"}
          </button>
          <p aria-live="polite" className="sr-only">
            {copiado ? "Enlace copiado al portapapeles" : ""}
          </p>

          {/* A la vista siempre: si el portapapeles falla, sigue habiendo
              forma de llevarse el enlace. */}
          <p className="break-all rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-[11px] leading-[15px] text-[#6B7280]">
            {enlace}
          </p>

          <button
            type="button"
            onClick={() => setAbierto(false)}
            className="self-center text-xs font-semibold leading-[15px] text-[#6B7280] hover:underline"
          >
            Cerrar
          </button>
        </div>
      </dialog>
    </>
  );
}
