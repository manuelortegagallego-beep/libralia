"use client";

import { useActionState } from "react";
import { sincronizarAhora } from "@/lib/instagram-actions";
import type { EstadoSync } from "@/lib/instagram/constantes";
import { PULSABLE } from "@/components/botones";

// El botón de traerse lo nuevo. Es de cliente solo para poder enseñar el
// resultado ("3 publicaciones nuevas") sin recargar ni inventarse un
// parámetro en la URL.
export function BotonSincronizar() {
  const [estado, accion, pendiente] = useActionState<EstadoSync>(
    async () => sincronizarAhora(),
    undefined
  );

  return (
    <form action={accion} className="flex flex-col gap-2">
      <button
        type="submit"
        disabled={pendiente}
        className={`${PULSABLE} self-start rounded-full bg-[#5B3FE0] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#4B32C4] disabled:opacity-60`}
      >
        {pendiente ? "Buscando…" : "Buscar reseñas nuevas"}
      </button>
      {estado?.ok && <p className="text-[13px] text-[#6B7280]">{estado.ok}</p>}
      {estado?.error && <p className="text-[13px] text-red-700">{estado.error}</p>}
    </form>
  );
}
