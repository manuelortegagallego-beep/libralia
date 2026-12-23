import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { fraunces } from "@/lib/fuentes";
import { IconoAtras } from "@/components/iconos";
import { LogoLibro } from "@/components/logo-libro";
import { PieLegal } from "@/components/pagina-legal";

// Las tres pantallas sin sesión (home, login y registro) comparten marco,
// marca e ilustración: antes la home usaba las imágenes de public/img y
// login/registro un SVG dibujado aparte, y cambiaban de aspecto al navegar
// de una a otra.

const DEGRADADO =
  "linear-gradient(125.71deg, #FDEFE2 6.96%, #FAE0C7 50.44%, #F6D4AE 93.91%)";

export function MarcoAcceso({ children }: { children: ReactNode }) {
  return (
    <main
      className="flex min-h-dvh flex-col items-center px-[26px] pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-6"
      style={{ backgroundImage: DEGRADADO }}
    >
      <div className="flex w-full max-w-sm flex-1 flex-col">{children}</div>
      {/* El pie legal también aquí: estas tres pantallas son las únicas que
          se ven sin cuenta, así que son el sitio donde alguien va a leer la
          privacidad ANTES de registrarse. */}
      <PieLegal className="mt-6 justify-center" />
    </main>
  );
}

// Volver a la bienvenida desde login y registro.
export function BotonVolver() {
  return (
    <Link
      href="/"
      aria-label="Volver"
      className="flex w-fit items-center rounded-3xl bg-white/50 p-2 text-[#2B2440] transition hover:bg-white/70"
    >
      <IconoAtras className="h-[19px] w-[19px]" />
    </Link>
  );
}

// `grande` es la bienvenida (marca a toda página con lema); el tamaño pequeño
// es el de login y registro, donde manda el formulario.
export function Marca({ grande = false }: { grande?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      {/* Casi sin relleno: el PNG ya trae su propio margen transparente
          alrededor del libro, y sumarle el del recuadro dejaba el dibujo
          diminuto. La caja sigue midiendo 58 px en grande y 43 en pequeño,
          como cuando era un icono de línea. */}
      <span
        className={`flex items-center ${
          grande ? "rounded-[19px] bg-white/60 p-[2px]" : "rounded-[14px] bg-white/60 p-[2px]"
        }`}
      >
        <LogoLibro tam={grande ? 54 : 39} />
      </span>
      <p
        className={`${fraunces.className} font-semibold text-[#2B2440] ${
          grande
            ? "text-[61px] leading-[74px] tracking-[-2px]"
            : "text-[43px] leading-[53px]"
        }`}
      >
        Libbook
      </p>
      {grande && (
        <p className="text-base font-medium leading-5 text-[#2B2440]">
          Tu biblioteca. A tu manera.
        </p>
      )}
    </div>
  );
}

export function IlustracionAcceso() {
  return (
    <Image
      src="/img/ilustracion-acceso.svg"
      alt=""
      width={312}
      height={216}
      priority
      className="w-full max-w-[312px]"
    />
  );
}

// Tarjeta blanca que sostiene los formularios de login y registro.
export function TarjetaAcceso({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col gap-[15px] rounded-[24px] bg-white px-[18px] py-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-[25px] font-bold leading-[31px] text-[#2B2440]">{titulo}</h1>
        <p className="text-[13px] leading-4 text-[#6B7280]">{subtitulo}</p>
      </div>
      {children}
    </div>
  );
}

// Separador "Inicia sesión con tu email" entre Google y el formulario.
export function SeparadorAcceso({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full items-center gap-2">
      <div className="h-px min-w-0 flex-1 bg-[#E5E7EB]" />
      <p className="flex-none text-[11px] font-medium leading-[14px] text-[#6B7280]">
        {children}
      </p>
      <div className="h-px min-w-0 flex-1 bg-[#E5E7EB]" />
    </div>
  );
}

export const CAMPO_ACCESO =
  "w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[14px] text-[13px] leading-4 text-[#2B2440] placeholder:text-[#9CA3AF] focus:border-[#C9BDEB] focus:outline-none";
export const ETIQUETA_ACCESO =
  "text-[13px] font-semibold leading-4 text-[#2B2440]";
export const BOTON_ACCESO =
  "w-full rounded-full px-3 py-[15px] text-center text-sm font-semibold leading-[17px] transition active:scale-[0.97] disabled:opacity-50";
