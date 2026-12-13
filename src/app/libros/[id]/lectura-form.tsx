"use client";

import { useActionState, useState, type ReactElement } from "react";
import { guardarLectura } from "@/lib/libros-actions";
import { SelectorEstrellas } from "@/components/selector-estrellas";
import { IconoCandado, IconoContactos, IconoGlobo } from "@/components/iconos";

const NIVELES = ["private", "contacts", "public"] as const;
type Visibilidad = (typeof NIVELES)[number];

const VISIBILIDAD: Record<
  Visibilidad,
  { etiqueta: string; Icono: (p: { className?: string }) => ReactElement }
> = {
  public: { etiqueta: "Pública", Icono: IconoGlobo },
  contacts: { etiqueta: "Solo contactos", Icono: IconoContactos },
  private: { etiqueta: "Privada", Icono: IconoCandado },
};

// Orden de la fila de chips: de más abierta a más cerrada, como en el diseño.
const ORDEN: Visibilidad[] = ["public", "contacts", "private"];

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
}) {
  const action = guardarLectura.bind(null, workId);
  const [state, formAction, pending] = useActionState(action, undefined);
  const [nivel, setNivel] = useState<Visibilidad>(visibilidad);

  // Nunca ofrecemos una visibilidad imposible: la lectura no puede ser más
  // pública que el libro (lo impone un trigger, CLAUDE.md §4.3).
  const permitidas = ORDEN.filter(
    (v) => NIVELES.indexOf(v) <= NIVELES.indexOf(maxVisibilidad)
  );

  return (
    <form action={formAction} className="flex flex-col gap-[13px]">
      <input type="hidden" name="visibility" value={nivel} />

      {!terminada && (
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Mientras lo estás leyendo solo puedes cambiar quién ve esta lectura.
          La valoración, la reseña y la nota personal se guardan al marcarlo
          como leído.
        </p>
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
          {terminada ? "Visibilidad de la reseña" : "Visibilidad de esta lectura"}
        </legend>
        <div className="flex flex-wrap gap-[5px]">
          {permitidas.map((v) => {
            const { etiqueta, Icono } = VISIBILIDAD[v];
            const activa = nivel === v;
            return (
              <label
                key={v}
                className={`flex cursor-pointer items-center justify-center gap-[5px] rounded-full px-2 py-[6px] text-[10px] font-semibold leading-[13px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#5B3FE0] ${
                  activa
                    ? "bg-[#EDE7FB] text-[#5B3FE0]"
                    : "border border-[#F3F4F6] text-[#6B7280]"
                }`}
              >
                <input
                  type="radio"
                  name="nivel"
                  value={v}
                  checked={activa}
                  onChange={() => setNivel(v)}
                  className="sr-only"
                />
                <Icono />
                {etiqueta}
              </label>
            );
          })}
        </div>
        {permitidas.length < ORDEN.length && (
          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            Tu lectura no puede ser más pública que el libro. Cambia antes la
            visibilidad del libro si quieres compartirla con más gente.
          </p>
        )}
      </fieldset>

      {state?.error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-[11px] leading-[14px] text-[#5B3FE0]">
          Cambios guardados.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-[#5B3FE0] px-3 py-[10px] text-[13px] font-semibold leading-4 text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
      >
        {pending ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}
