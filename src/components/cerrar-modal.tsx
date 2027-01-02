"use client";

import { PULSABLE } from "./botones";

// La «×» de cerrar un modal, arriba a la derecha (02-01-2027).
//
// ESCRITA UNA VEZ Y NO CUATRO, que es la lección que ya se pagó con el
// `m-auto` del <dialog> de compartir (§12, 27-12-2026): el mismo componente
// copiado en dos ficheros y solo uno con la línea que lo centraba.
//
// ES EL CARÁCTER «×», NO UN ICONO DE LÍNEA, y eso viene del modal de
// "Lleva Libbook contigo", que ya lo hacía así: es lo que usan también los
// dos banners de Inicio, y un dibujo nuevo para lo mismo los haría divergir.
//
// El <dialog> sigue cerrándose con Esc, que es lo que da de serie; esto es
// para el dedo, que es lo que no daba.
export function CerrarModal({ onCerrar }: { onCerrar: () => void }) {
  return (
    <button
      type="button"
      onClick={onCerrar}
      aria-label="Cerrar"
      className={`${PULSABLE} absolute right-[10px] top-[10px] flex h-[28px] w-[28px] items-center justify-center rounded-full text-[19px] leading-none text-[#9CA3AF] hover:bg-[#F3F4F6]`}
    >
      ×
    </button>
  );
}
