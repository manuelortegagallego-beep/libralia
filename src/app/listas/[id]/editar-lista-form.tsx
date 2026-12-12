"use client";

import { actualizarLista } from "@/lib/listas-actions";
import { ETIQUETA_VISIBILIDAD, type Visibilidad } from "@/lib/visibilidad";

const NIVELES_VISIBILIDAD: Visibilidad[] = ["private", "contacts", "public"];

export function EditarListaForm({
  lista,
}: {
  lista: { id: string; name: string; description: string | null; visibility: Visibilidad };
}) {
  const action = actualizarLista.bind(null, lista.id);

  return (
    <details className="rounded-2xl border border-gray-100 p-4">
      <summary className="cursor-pointer text-sm font-medium text-[#2B2440]">
        Editar lista
      </summary>
      <form action={action} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="name" className="text-sm font-medium text-gray-700">
            Nombre
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={100}
            defaultValue={lista.name}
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
            defaultValue={lista.description ?? ""}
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
                  defaultChecked={v === lista.visibility}
                  className="accent-[#5B3FE0]"
                />
                {ETIQUETA_VISIBILIDAD[v]}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="submit"
          className="self-start rounded-full bg-[#5B3FE0] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4]"
        >
          Guardar
        </button>
      </form>
    </details>
  );
}
