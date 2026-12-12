"use client";

import { useActionState } from "react";
import { crearLista } from "@/lib/listas-actions";
import { ETIQUETA_VISIBILIDAD, type Visibilidad } from "@/lib/visibilidad";

const NIVELES_VISIBILIDAD: Visibilidad[] = ["private", "contacts", "public"];

export function NuevaListaForm() {
  const [state, formAction, pending] = useActionState(crearLista, undefined);

  return (
    <details className="rounded-2xl border border-gray-100 p-4">
      <summary className="cursor-pointer text-sm font-medium text-[#2B2440]">
        + Nueva lista
      </summary>
      <form action={formAction} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="name" className="text-sm font-medium text-gray-700">
            Nombre
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={100}
            className="mt-1 w-full rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="description" className="text-sm font-medium text-gray-700">
            Descripción (opcional)
          </label>
          <textarea
            id="description"
            name="description"
            rows={2}
            maxLength={500}
            className="mt-1 w-full rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
          />
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-gray-700">Visibilidad</legend>
          <div className="mt-1 flex gap-4">
            {NIVELES_VISIBILIDAD.map((v) => (
              <label key={v} className="flex items-center gap-1.5 text-sm text-gray-700">
                <input
                  type="radio"
                  name="visibility"
                  value={v}
                  defaultChecked={v === "private"}
                  className="accent-[#5B3FE0]"
                />
                {ETIQUETA_VISIBILIDAD[v]}
              </label>
            ))}
          </div>
        </fieldset>
        {state?.error && (
          <p role="alert" className="text-sm text-red-600">
            {state.error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-full bg-[#5B3FE0] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
        >
          {pending ? "Creando…" : "Crear lista"}
        </button>
      </form>
    </details>
  );
}
