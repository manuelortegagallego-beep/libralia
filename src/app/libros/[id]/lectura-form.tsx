"use client";

import { useActionState, useState } from "react";
import { guardarLectura } from "@/lib/libros-actions";
import { SelectorEstrellas } from "@/components/selector-estrellas";
import { ToggleVisibilidad } from "@/components/toggle-visibilidad";
import { type Visibilidad } from "@/lib/visibilidad";

const ETIQUETA_SECCION = "text-[13px] font-bold leading-4 text-[#2B2440]";
const CAMPO =
  "w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-xs leading-[15px] text-[#555064] placeholder:text-[#9CA3AF] focus:border-[#C9BDEB] focus:outline-none";

export function LecturaForm({
  workId,
  terminada,
  rating,
  review,
  personalNote,
  spoilers,
  visibilidad,
  maxVisibilidad,
  finishedOn,
  hoy,
}: {
  workId: string;
  // La base solo deja valorar, reseñar y anotar lecturas terminadas
  // (reading_sessions_check1), así que esos tres campos no se pintan mientras
  // la lectura siga abierta o abandonada: ahí solo se cambia la visibilidad.
  terminada: boolean;
  rating: number | null;
  review: string;
  personalNote: string;
  spoilers: boolean;
  visibilidad: Visibilidad;
  maxVisibilidad: Visibilidad;
  // Puede ser null: desde el 14-12-2026 un libro se marca como leído sin
  // fecha salvo que el usuario la sepa. Aquí se puede añadir después.
  finishedOn: string | null;
  hoy: string;
}) {
  const action = guardarLectura.bind(null, workId);
  const [state, formAction, pending] = useActionState(action, undefined);
  const [conFecha, setConFecha] = useState(Boolean(finishedOn));

  // "Guardar cambios" solo aparece cuando de verdad hay algo que guardar
  // (17-12-2026). Un botón permanente al pie de la ficha invita a pulsarlo
  // sin haber tocado nada, y entonces no hace nada visible: parece que la
  // pantalla no responde. El `onChange` del formulario vale para todos los
  // campos de una vez —en React es el evento `input`, que burbujea desde
  // textos, textareas, casillas y radios—, así que no hay que comparar
  // valor a valor ni mantener una copia del estado inicial.
  const [sucio, setSucio] = useState(false);
  // Tras guardar con éxito vuelve a estar limpio. Se compara el objeto de
  // estado, no `state.ok`, que se queda a true y volvería a limpiar el
  // formulario en cuanto se tocara algo después.
  const [ultimoState, setUltimoState] = useState(state);
  if (state !== ultimoState) {
    setUltimoState(state);
    if (state?.ok) setSucio(false);
  }

  return (
    <form
      action={formAction}
      onChange={() => setSucio(true)}
      className="flex flex-col gap-[13px]"
    >
      {!terminada && (
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Mientras lo estás leyendo solo puedes cambiar quién ve esta lectura.
          La valoración, la reseña y la nota personal se guardan al marcarlo
          como leído.
        </p>
      )}

      {terminada && (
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
          {conFecha && (
            <div className="flex flex-col gap-[5px]">
              <label htmlFor="finished_on" className={ETIQUETA_SECCION}>
                Fecha de fin
              </label>
              <input
                id="finished_on"
                name="finished_on"
                type="date"
                max={hoy}
                defaultValue={finishedOn ?? hoy}
                className={CAMPO}
              />
            </div>
          )}
        </div>
      )}

      {terminada && (
      <fieldset className="flex flex-col gap-[5px]">
        <legend className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
          Tu valoración
        </legend>
        <SelectorEstrellas name="rating" valorInicial={rating ?? 0} />
      </fieldset>
      )}

      {terminada && (
      <div className="flex flex-col gap-[5px]">
        <label htmlFor="review" className={ETIQUETA_SECCION}>
          Reseña
        </label>
        <textarea
          id="review"
          name="review"
          rows={4}
          maxLength={10000}
          defaultValue={review}
          placeholder="Qué te ha parecido (opcional)"
          className={CAMPO}
        />
        <label className="flex items-center gap-2 text-[11px] text-[#6B7280]">
          <input type="checkbox" name="contains_spoilers" defaultChecked={spoilers} />
          Contiene spoilers
        </label>
      </div>
      )}

      {terminada && (
      <div className="flex flex-col gap-[5px]">
        <label htmlFor="personal_note" className={ETIQUETA_SECCION}>
          Nota personal
        </label>
        <textarea
          id="personal_note"
          name="personal_note"
          rows={3}
          maxLength={2000}
          defaultValue={personalNote}
          placeholder="Solo para ti (opcional)"
          className={CAMPO}
        />
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Nunca se enseña a nadie más, pase lo que pase con la visibilidad.
        </p>
      </div>
      )}

      <fieldset className="flex flex-col gap-[5px]">
        <legend className={ETIQUETA_SECCION}>
          {terminada ? "Quién ve tu reseña" : "Quién ve esta lectura"}
        </legend>
        {/* La lectura no puede ser más pública que el libro: lo impone un
            trigger (CLAUDE.md §4.3), así que ni se ofrece. */}
        <ToggleVisibilidad
          name="visibility"
          valor={visibilidad}
          maximo={maxVisibilidad}
        />
        {maxVisibilidad === "private" && (
          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            Tu lectura no puede ser más pública que el libro. Cambia antes la
            visibilidad del libro si quieres compartirla con tus seguidores.
          </p>
        )}
      </fieldset>

      {state?.error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {state.error}
        </p>
      )}
      {/* El acuse se retira en cuanto se vuelve a tocar algo: si no, decía
          "guardados" con cambios sin guardar delante. */}
      {state?.ok && !sucio && (
        <p role="status" className="text-[11px] leading-[14px] text-[#5B3FE0]">
          Cambios guardados.
        </p>
      )}

      {sucio && (
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-[#5B3FE0] px-3 py-[10px] text-[13px] font-semibold leading-4 text-white transition active:scale-[0.97] hover:bg-[#4B32C4] disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      )}
    </form>
  );
}
