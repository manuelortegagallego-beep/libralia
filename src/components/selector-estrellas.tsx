"use client";

import { useState } from "react";
import { Estrella } from "./iconos";

function formatear(valor: number) {
  return valor.toFixed(1).replace(".", ",");
}

// Valoración en medias estrellas. Cada estrella son dos radios invisibles
// (mitad izquierda y mitad derecha), así que se puede recorrer con el teclado
// como cualquier grupo de radios; el valor viaja en un input oculto para que
// el servidor lo reciba con el nombre que espera.
export function SelectorEstrellas({
  name,
  valorInicial = 0,
  tam = 22,
}: {
  name: string;
  valorInicial?: number;
  tam?: number;
}) {
  const [valor, setValor] = useState(valorInicial);

  return (
    <div className="flex items-center gap-[3px]">
      <input type="hidden" name={name} value={valor ? String(valor) : ""} />
      {[1, 2, 3, 4, 5].map((posicion) => (
        <span
          key={posicion}
          style={{ width: tam, height: tam }}
          className="relative flex flex-none rounded has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#5B3FE0]"
        >
          <Estrella
            tam={tam}
            tipo={
              valor >= posicion ? "llena" : valor >= posicion - 0.5 ? "media" : "vacia"
            }
          />
          {[posicion - 0.5, posicion].map((v, i) => (
            <label
              key={v}
              className="absolute top-0 h-full w-1/2 cursor-pointer"
              style={{ left: i === 0 ? 0 : "50%" }}
            >
              <input
                type="radio"
                name={`${name}_estrellas`}
                value={v}
                checked={valor === v}
                onChange={() => setValor(v)}
                className="sr-only"
              />
              <span className="sr-only">{formatear(v)} de 5 estrellas</span>
            </label>
          ))}
        </span>
      ))}
      {valor > 0 ? (
        <span className="ml-1 text-xs font-semibold leading-[15px] text-[#5B3FE0]">
          {formatear(valor)} / 5
        </span>
      ) : (
        <span className="ml-1 text-xs leading-[15px] text-[#6B7280]">Sin valorar</span>
      )}
      {valor > 0 && (
        <button
          type="button"
          onClick={() => setValor(0)}
          className="ml-2 rounded-full border border-[#F3F4F6] px-2 py-[3px] text-[10px] font-semibold text-[#6B7280]"
        >
          Quitar
        </button>
      )}
    </div>
  );
}
