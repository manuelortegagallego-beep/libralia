"use client";

import { useState, type ReactElement } from "react";
import { IconoCandado, IconoContactos, IconoGlobo } from "./iconos";
import {
  ETIQUETA_VISIBILIDAD,
  NIVELES_OFRECIDOS,
  ORDEN_VISIBILIDAD,
  type Visibilidad,
} from "@/lib/visibilidad";

const ICONO: Record<Visibilidad, (p: { className?: string }) => ReactElement> = {
  contacts: IconoContactos,
  private: IconoCandado,
  public: IconoGlobo,
};

export function ToggleVisibilidad({
  name,
  valor,
  autoEnviar = false,
  maximo,
}: {
  name: string;
  valor: Visibilidad;
  // Cuando el toggle es el único control de su formulario, elegir ya guarda:
  // no hace falta un botón aparte. Dentro de un formulario más grande se
  // queda quieto y guarda el botón del formulario.
  autoEnviar?: boolean;
  // Tope opcional: una lectura no puede ser más pública que su libro.
  maximo?: Visibilidad;
}) {
  // El nivel elegido manda hasta que la página se vuelva a cargar. No se
  // sincroniza con la prop: tras guardar, Next vuelve a pintar el formulario
  // y la elección recién hecha no debe perderse.
  const [nivel, setNivel] = useState<Visibilidad>(valor);

  const permitidos = NIVELES_OFRECIDOS.filter(
    (v) =>
      !maximo ||
      ORDEN_VISIBILIDAD.indexOf(v) <= ORDEN_VISIBILIDAD.indexOf(maximo)
  );
  // Desde el 31-12-2026 «Público» es uno de los tres niveles ofrecidos, así
  // que ya no hay que añadirlo a mano: el apaño de enseñarlo solo cuando la
  // fila ya lo era —para no mentir sobre quién la ve— sobra.
  const opciones: Visibilidad[] = permitidos;

  return (
    // El margen va aquí y no en cada formulario: así los chips respiran
    // siempre lo mismo bajo su etiqueta, se use donde se use.
    <div className="mt-[5px] flex flex-wrap gap-[7px]">
      {opciones.map((v) => {
        const Icono = ICONO[v];
        const activa = nivel === v;
        return (
          <label
            key={v}
            className={`flex cursor-pointer items-center justify-center gap-[5px] rounded-full px-[10px] py-[6px] text-[11px] font-semibold leading-[14px] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#5B3FE0] ${
              activa
                ? "bg-[#EDE7FB] text-[#5B3FE0]"
                : "border border-[#F3F4F6] text-[#6B7280] hover:bg-gray-50"
            }`}
          >
            {/* Radios sin controlar (defaultChecked, no checked) a propósito:
                React 19 reinicia el formulario al terminar la acción, y un
                radio controlado vuelve entonces al valor que tenía al
                montarse, deshaciendo lo que acababa de elegir el usuario.
                Con defaultChecked, React actualiza el atributo en cada
                render, así que el reinicio devuelve el nivel elegido. */}
            <input
              type="radio"
              name={name}
              value={v}
              defaultChecked={activa}
              onChange={(e) => {
                setNivel(v);
                if (autoEnviar) e.currentTarget.form?.requestSubmit();
              }}
              className="sr-only"
            />
            <Icono />
            {ETIQUETA_VISIBILIDAD[v]}
          </label>
        );
      })}
    </div>
  );
}
