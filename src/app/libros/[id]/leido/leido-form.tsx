"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { registrarLectura } from "@/lib/libros-actions";
import { SelectorEstrellas } from "@/components/selector-estrellas";
import { ToggleVisibilidad } from "@/components/toggle-visibilidad";
import { type Visibilidad } from "@/lib/visibilidad";

const ETIQUETA = "text-[13px] font-bold leading-4 text-[#2B2440]";
const CAMPO =
  "w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-xs leading-[15px] text-[#555064] placeholder:text-[#9CA3AF] focus:border-[#C9BDEB] focus:outline-none";

export function LeidoForm({
  workId,
  maxVisibilidad,
  hoy,
  avisarFuente,
  avisarEvento,
}: {
  workId: string;
  maxVisibilidad: Visibilidad;
  // La fecha de hoy la calcula el servidor: un `new Date()` dentro del
  // componente es un valor inestable y Next avisa al prerenderizar.
  hoy: string;
  // De qué evento de Actividad viene, cuando se ha llegado por "También lo
  // leí". Sirve para avisar a quien lo publicó; que ese evento estuviera de
  // verdad en tu feed lo comprueba la base, no esto.
  avisarFuente?: string;
  avisarEvento?: string;
}) {
  const action = registrarLectura.bind(null, workId);
  const [state, formAction, pending] = useActionState(action, undefined);
  // Un libro se guarda SIN fecha de fin: mucha gente no se acuerda de cuándo
  // lo terminó y obligarles a poner una fecha falsa ensucia las estadísticas.
  // Quien la sepa, la añade con este interruptor.
  const [conFecha, setConFecha] = useState(false);

  return (
    <form action={formAction} className="flex flex-col gap-[13px]">
      {avisarFuente && avisarEvento && (
        <>
          <input type="hidden" name="avisar_fuente" value={avisarFuente} />
          <input type="hidden" name="avisar_evento" value={avisarEvento} />
        </>
      )}

      <div className="flex flex-col gap-[7px]">
        <label className="flex items-center gap-2 text-[13px] leading-4 text-[#555064]">
          <input
            type="checkbox"
            checked={conFecha}
            onChange={(e) => setConFecha(e.target.checked)}
            className="accent-[#5B3FE0]"
          />
          Sé cuándo lo terminé
        </label>
        {conFecha ? (
          <div className="flex flex-col gap-[5px]">
            <label htmlFor="finished_on" className={ETIQUETA}>
              Fecha de fin
            </label>
            <input
              id="finished_on"
              name="finished_on"
              type="date"
              max={hoy}
              defaultValue={hoy}
              className={CAMPO}
            />
          </div>
        ) : (
          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            Se guardará sin fecha. Puedes añadirla luego desde la ficha.
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-[5px]">
        <legend className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
          Tu valoración
        </legend>
        <SelectorEstrellas name="rating" />
      </fieldset>

      <div className="flex flex-col gap-[5px]">
        <label htmlFor="review" className={ETIQUETA}>
          Reseña
        </label>
        <textarea
          id="review"
          name="review"
          rows={5}
          maxLength={10000}
          placeholder="Qué te ha parecido (opcional)"
          className={CAMPO}
        />
        <label className="flex items-center gap-2 text-[11px] text-[#6B7280]">
          <input type="checkbox" name="contains_spoilers" />
          Contiene spoilers
        </label>
      </div>

      <div className="flex flex-col gap-[5px]">
        <label htmlFor="personal_note" className={ETIQUETA}>
          Nota personal
        </label>
        <textarea
          id="personal_note"
          name="personal_note"
          rows={3}
          maxLength={2000}
          placeholder="Solo para ti (opcional)"
          className={CAMPO}
        />
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Nunca se enseña a nadie más, pase lo que pase con la visibilidad de la
          lectura.
        </p>
      </div>

      <fieldset className="flex flex-col gap-[5px]">
        <legend className={ETIQUETA}>Quién ve esta lectura</legend>
        <ToggleVisibilidad
          name="visibility"
          valor={maxVisibilidad}
          maximo={maxVisibilidad}
        />
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Nunca puede ser más pública que la visibilidad del libro.
        </p>
      </fieldset>

      {state?.error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {state.error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="flex-1 rounded-full bg-[#5B3FE0] px-3 py-[10px] text-[13px] font-semibold leading-4 text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar lectura"}
        </button>
        <Link
          href={`/libros/${workId}`}
          className="rounded-full border border-[#DAD2F8] px-4 py-[10px] text-xs font-semibold text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
