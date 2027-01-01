"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { IconoCopiar, IconoInvitar, IconoWhatsapp } from "./iconos";
import { BannerPromo, BOTON_BANNER, TextoBanner } from "./banner-promo";
import { useBannerAperturaVisible } from "./banner-apertura";
import { useBannerInstalarVisible } from "./instalar-app";
import { PULSABLE } from "./botones";

// Botón "Invita a un amigo" + su modal. El enlace y el mensaje los calcula el
// servidor (el dominio sale de la petición, CLAUDE.md §11) y llegan hechos.
export function InvitarAmigo({
  enlace,
  mensaje,
  variante = "secundario",
}: {
  enlace: string;
  mensaje: string;
  variante?: "secundario" | "principal" | "banner";
}) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [oculto, setOculto] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  // Solo importa en la variante `banner`, pero el hook no puede ir dentro de
  // un `if`: se llama siempre y se usa abajo donde hace falta.
  const hayBannerInstalar = useBannerInstalarVisible();
  // Y cede también ante el aviso de la apertura (31-12-2026), que va
  // delante de los dos: tres banners seguidos bajo el saludo son una
  // pared de avisos.
  const hayBannerApertura = useBannerAperturaVisible();

  // <dialog> en modo modal: trae gratis el foco atrapado, el cierre con Esc y
  // el fondo inerte, que a mano habría que escribir y mantener.
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  // Cierra el diálogo al desmontar, por lo mismo que en `modal-libro.tsx`
  // (29-12-2026): un <dialog> que se va abierto se queda en el top layer y su
  // `::backdrop` deja inerte la pantalla de destino. Aquí dentro no hay
  // enlaces internos -- solo WhatsApp, que abre otra pestaña --, pero el
  // botón "atrás" del sistema con la PWA instalada sí desmonta esto.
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
      // El portapapeles no está disponible (navegador viejo, o la página no
      // va por https). El enlace se queda a la vista para copiarlo a mano.
      setCopiado(false);
    }
  }

  const clases =
    variante === "principal"
      ? "flex w-full items-center justify-center gap-2 rounded-full bg-[#5B3FE0] px-4 py-[10px] text-[13px] font-semibold leading-4 text-white transition hover:bg-[#4B32C4]"
      : "flex w-fit items-center gap-2 rounded-full border border-[#DAD2F8] px-[13px] py-[9px] text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]";

  if (
    variante === "banner" &&
    (oculto || estaOculto() || hayBannerInstalar || hayBannerApertura)
  ) {
    return null;
  }

  function descartar() {
    recordarOculto();
    setOculto(true);
  }

  const disparador =
    variante === "banner" ? (
      <BannerPromo
        titulo="Leer es mejor en compañía"
        imagen={{ src: "/img/banner-invitar.webp", alt: "", ancho: 720, alto: 336 }}
        icono={<IconoInvitar />}
        onDescartar={descartar}
      >
        <TextoBanner>
          Invita a tus amigos y descubre qué están leyendo.
        </TextoBanner>
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className={`${PULSABLE} ${BOTON_BANNER}`}
        >
          <IconoInvitar />
          Invitar a mis amigos
        </button>
      </BannerPromo>
    ) : (
      <button type="button" onClick={() => setAbierto(true)} className={clases}>
        <IconoInvitar />
        Invita a un amigo
      </button>
    );

  return (
    <>
      {disparador}

      {/* El modal es el que HACE algo: ofrece WhatsApp, copiar y el enlace a
          la vista. El banner solo es el gancho. Por eso el banner no lo
          sustituye: lo abre. */}
      <dialog
        ref={dialogo}
        onClose={() => setAbierto(false)}
        aria-labelledby="invitar-titulo"
        className="m-auto w-[calc(100%-44px)] max-w-[340px] rounded-[22px] p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col items-center gap-[13px] px-[20px] pb-[18px] pt-[20px] text-center">
          {/* La misma ilustración que el banner, aquí a tamaño grande: es lo
              que ata las dos piezas visualmente. */}
          <Image
            src="/img/banner-invitar.webp"
            alt=""
            width={720}
            height={336}
            priority
            className="h-auto w-full"
          />

          <h2
            id="invitar-titulo"
            className="text-[20px] font-bold leading-[25px] text-[#2B2440]"
          >
            Leer es mejor en compañía
          </h2>
          <p className="text-[13px] leading-[19px] text-[#555064]">
            Invita a tus amigos a Libbook y descubre qué están leyendo. Quien
            abra tu enlace podrá crear su cuenta, y al terminar te llegará su
            solicitud de contacto.
          </p>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${PULSABLE} flex w-full items-center justify-center gap-2 rounded-full bg-[#5B3FE0] px-4 py-[12px] text-[13px] font-semibold leading-4 text-white transition hover:bg-[#4B32C4]`}
          >
            <IconoWhatsapp />
            Enviar por WhatsApp
          </a>

          <button
            type="button"
            onClick={copiar}
            className={`${PULSABLE} flex w-full items-center justify-center gap-2 rounded-full border border-[#DAD2F8] px-4 py-[11px] text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB]`}
          >
            <IconoCopiar />
            {copiado ? "¡Copiado!" : "Copiar enlace"}
          </button>
          <p aria-live="polite" className="sr-only">
            {copiado ? "Enlace copiado al portapapeles" : ""}
          </p>

          {/* A la vista siempre: si el portapapeles falla, sigue habiendo
              forma de llevarse el enlace. */}
          <p className="w-full break-all rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-[11px] leading-[15px] text-[#6B7280]">
            {enlace}
          </p>

          <button
            type="button"
            onClick={() => setAbierto(false)}
            className="text-xs font-semibold leading-[15px] text-[#6B7280] underline hover:text-[#2B2440]"
          >
            Ahora no
          </button>
        </div>
      </dialog>
    </>
  );
}

// El banner de invitar se descarta igual que el de instalar: 30 días en
// `localStorage`, y vuelve. No es lo mismo que el botón de Contactos, que
// está siempre porque ahí se va a buscarlo a propósito.
const CLAVE_OCULTO = "libbook_invitar_oculto";
const DIAS_OCULTO = 30;

function estaOculto() {
  try {
    const guardadoEn = Number(window.localStorage.getItem(CLAVE_OCULTO));
    if (!guardadoEn) return false;
    return Date.now() - guardadoEn < DIAS_OCULTO * 24 * 60 * 60 * 1000;
  } catch {
    // Safari en navegación privada lanza al tocar localStorage.
    return false;
  }
}

function recordarOculto() {
  try {
    window.localStorage.setItem(CLAVE_OCULTO, String(Date.now()));
  } catch {
    // Sin memoria, el banner volverá a salir. Es el mal menor.
  }
}
