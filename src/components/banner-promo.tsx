"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { PULSABLE } from "@/components/botones";

// Marco común de los banners de Inicio: el de instalar la app y el de invitar
// a un amigo (25-12-2026). Antes cada uno se pintaba a su manera y el de
// invitar ni siquiera existía: era un botón suelto en Contactos y Actividad.
//
// POR QUÉ MELOCOTÓN Y NO LILA. §12 reservaba el melocotón a las pantallas sin
// sesión, pero aquí hace falta: justo encima va la tarjeta de saludo, que es
// un degradado lila, y un banner lila se leía como parte de ella —es el mismo
// motivo por el que el de instalar era blanco—. El blanco tampoco sirve ya,
// porque con ilustración el banner tiene que pesar más que una nota al pie.
// El melocotón es color de marca, no uno nuevo, y es el único que se
// distingue a la vez del lila de arriba y del blanco de la pantalla.
//
// POR QUÉ UNA SOLA FILA Y NO UN MODAL. El diseño de referencia traía las dos
// cosas, banner y modal, diciendo lo mismo. Un modal que solo anuncia algo se
// interpone sin aportar: hay que cerrarlo para seguir. El banner se lee de
// paso y se descarta con un gesto. El modal se queda SOLO donde hace algo:
// el de compartir la invitación, que ofrece WhatsApp y copiar.

export function BannerPromo({
  titulo,
  imagen,
  icono,
  onDescartar,
  children,
}: {
  titulo: string;
  // Ilustración opcional, con fondo transparente. Lleva sus medidas reales
  // porque las dos no comparten proporción —la de invitar es apaisada y la de
  // instalar casi cuadrada—, y con un alto escrito a fuego aquí la segunda
  // reservaría un hueco que no es el suyo y la fila daría un salto al cargar.
  // Mientras no haya ilustración, el icono ocupa su sitio: el banner funciona
  // igual, solo más sobrio.
  imagen?: { src: string; alt: string; ancho: number; alto: number };
  icono?: ReactNode;
  // Sin esto no se pinta la "×": la entrada de Mi cuenta no se descarta nunca.
  onDescartar?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="relative flex items-start gap-[11px] overflow-hidden rounded-[20px] border border-[#F3D9BE] bg-[#FDEFE2] px-[14px] py-[13px]">
      {imagen ? (
        // 84 px de ancho y el alto que le toque: las ilustraciones son escenas
        // con varias figuras y en un cuadrado de 60 px se vuelven una mancha.
        <Image
          src={imagen.src}
          alt={imagen.alt}
          width={imagen.ancho}
          height={imagen.alto}
          className="mt-[2px] h-auto w-[84px] flex-none"
        />
      ) : (
        icono && (
          <span className="mt-[2px] flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full bg-white text-[#5B3FE0]">
            {icono}
          </span>
        )
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
        {/* El hueco de la derecha es para la "×", que va superpuesta: sin él,
            un título largo se le metía debajo. */}
        <p className="pr-[20px] text-[14px] font-bold leading-[18px] tracking-[-0.2px] text-[#2B2440]">
          {titulo}
        </p>
        {children}
      </div>

      {onDescartar && (
        <button
          type="button"
          onClick={onDescartar}
          aria-label="Ahora no"
          className={`${PULSABLE} absolute right-[8px] top-[8px] flex h-[26px] w-[26px] items-center justify-center rounded-full text-[18px] leading-none text-[#8A7F6E] hover:bg-white/70`}
        >
          ×
        </button>
      )}
    </section>
  );
}

// El texto del banner. Va aparte para que los dos usen el mismo tamaño.
export function TextoBanner({ children }: { children: ReactNode }) {
  return <p className="text-[12.5px] leading-[17px] text-[#6B5B4A]">{children}</p>;
}

export const BOTON_BANNER =
  "inline-flex items-center justify-center gap-[6px] self-start rounded-full bg-[#5B3FE0] px-[14px] py-[8px] text-[12px] font-semibold leading-[15px] text-white transition hover:bg-[#4B32C4]";

export const BOTON_BANNER_SECUNDARIO =
  "inline-flex items-center justify-center gap-[6px] self-start rounded-full border border-[#DAD2F8] bg-white px-[14px] py-[8px] text-[12px] font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]";
