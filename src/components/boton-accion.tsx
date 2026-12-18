"use client";

import Link, { useLinkStatus } from "next/link";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { PULSABLE } from "./botones";

// Botones que avisan de que están trabajando (18-12-2026).
//
// Hasta hoy, pulsar "Me lo apunto" o "Guardar cambios" no cambiaba nada en
// pantalla hasta que contestaba el servidor: en una red lenta parecía que la
// app no había oído el toque, y lo natural era volver a pulsar.
//
// Son dos mecanismos porque hay dos clases de botón, y ninguno de los dos
// añade dependencias: `useFormStatus` (React) sabe si la acción de servidor
// del formulario que lo contiene sigue en marcha, y `useLinkStatus` (Next 16)
// si la navegación que arrancó un <Link> todavía no ha llegado. Los dos solo
// funcionan DENTRO del elemento al que se refieren, de ahí que el estado del
// enlace viva en un hijo y no en el propio <Link>.
//
// El texto no se sustituye por la rueda: se queda donde está y la rueda se
// pinta encima. Si se cambiara, el botón cambiaría de ancho al pulsarlo y la
// fila entera daría un salto.

function Rueda() {
  return (
    <svg
      className="h-[14px] w-[14px] animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Contenido({ ocupado, children }: { ocupado: boolean; children: ReactNode }) {
  return (
    <>
      {/* `invisible` y no `hidden`: el texto sigue ocupando su sitio, así que
          el botón no se encoge mientras espera. */}
      <span className={`flex items-center gap-[4px] ${ocupado ? "invisible" : ""}`}>
        {children}
      </span>
      {ocupado && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Rueda />
        </span>
      )}
    </>
  );
}

// Botón que envía un formulario con acción de servidor.
export function BotonEnvio({
  children,
  className = "",
  ...resto
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      // Sin esto se puede pulsar dos veces y mandar la acción dos veces.
      disabled={pending}
      aria-busy={pending}
      className={`${PULSABLE} ${className}`}
      {...resto}
    >
      <Contenido ocupado={pending}>{children}</Contenido>
    </button>
  );
}

function EstadoEnlace({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <Contenido ocupado={pending}>{children}</Contenido>;
}

// Enlace que lleva a otra pantalla y avisa mientras tanto.
export function EnlaceAccion({
  href,
  children,
  className = "",
  ...resto
}: { href: string; children: ReactNode } & Omit<
  React.ComponentProps<typeof Link>,
  "href" | "children"
>) {
  return (
    <Link href={href} className={`${PULSABLE} ${className}`} {...resto}>
      <EstadoEnlace>{children}</EstadoEnlace>
    </Link>
  );
}
