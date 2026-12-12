"use client";

import { useActionState } from "react";
import { crearLista } from "@/lib/listas-actions";

const NIVELES_VISIBILIDAD = ["private", "contacts", "public"] as const;
const ETIQUETA: Record<(typeof NIVELES_VISIBILIDAD)[number], string> = {
  private: "Privada",
  contacts: "Solo contactos",
  public: "Pública",
};

export function NuevaListaForm() {
  const [state, formAction, pending] = useActionState(crearLista, undefined);

  return (
    <details className="rounded-md border border-gray-200 p-3">
      <summary className="cursor-pointer text-sm font-medium text-gray-900">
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
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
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
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-gray-700">Visibilidad</legend>
          <div className="mt-1 flex gap-4">
            {NIVELES_VISIBILIDAD.map((v) => (
              <label key={v} className="flex items-center gap-1.5 text-sm text-gray-700">
                <input type="radio" name="visibility" value={v} defaultChecked={v === "private"} />
                {ETIQUETA[v]}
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
          className="self-start rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Creando…" : "Crear lista"}
        </button>
      </form>
    </details>
  );
}
