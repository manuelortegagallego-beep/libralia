"use client";

import { actualizarLista } from "@/lib/listas-actions";
import { ToggleVisibilidad } from "@/components/toggle-visibilidad";
import { type Visibilidad } from "@/lib/visibilidad";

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
        <fieldset className="flex flex-col gap-1">
          <legend className="text-sm font-medium text-gray-700">Quién la ve</legend>
          <ToggleVisibilidad name="visibility" valor={lista.visibility} />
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
