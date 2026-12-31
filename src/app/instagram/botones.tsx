"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { sincronizarAhora } from "@/lib/instagram-actions";
import type { EstadoSync } from "@/lib/instagram/constantes";
import { PULSABLE } from "@/components/botones";

// El botón de traerse lo nuevo. Es de cliente solo para poder enseñar el
// resultado ("3 publicaciones nuevas") sin recargar ni inventarse un
// parámetro en la URL.
//
// `irA` es para cuando este botón NO está en la pantalla donde se revisan:
// desde Inicio, encontrar algo y quedarse allí obligaría a buscar a mano
// dónde está. Se navega SOLO si hay algo que ver; con cero publicaciones
// nuevas se queda y lo dice, que es lo contrario de mandar a alguien a una
// pantalla para que descubra él solo que no había nada.
//
// La navegación va DENTRO de la acción y no en un efecto: así ocurre con el
// resultado en la mano, sin un render intermedio que pintaría el mensaje un
// instante antes de irse.
// `secundario` lo usa Inicio cuando al lado hay ya un "Revisarlas" en morado
// sólido: dos botones sólidos juntos no dicen cuál es el principal, y el
// principal ahí es revisar lo que ya está esperando.
export function BotonSincronizar({
  irA,
  secundario = false,
}: { irA?: string; secundario?: boolean } = {}) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoSync>(async () => {
    const r = await sincronizarAhora();
    if (irA && r?.nuevas) router.push(irA);
    return r;
  }, undefined);

  return (
    <form action={accion} className="flex flex-col gap-2">
      <button
        type="submit"
        disabled={pendiente}
        className={`${PULSABLE} self-start rounded-full px-5 py-2 text-[13px] font-semibold disabled:opacity-60 ${
          secundario
            ? "border border-[#DAD2F8] bg-white text-[#5B3FE0] hover:bg-[#EDE7FB]"
            : "bg-[#5B3FE0] text-white hover:bg-[#4B32C4]"
        }`}
      >
        {pendiente ? "Buscando…" : "Buscar reseñas nuevas"}
      </button>
      {estado?.ok && <p className="text-[13px] text-[#6B7280]">{estado.ok}</p>}
      {estado?.error && <p className="text-[13px] text-red-700">{estado.error}</p>}
    </form>
  );
}
