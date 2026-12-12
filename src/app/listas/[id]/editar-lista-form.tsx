"use client";

import { actualizarLista } from "@/lib/listas-actions";

const NIVELES_VISIBILIDAD = ["private", "contacts", "public"] as const;
const ETIQUETA: Record<(typeof NIVELES_VISIBILIDAD)[number], string> = {
  private: "Privada",
  contacts: "Solo contactos",
  public: "Pública",
};

export function EditarListaForm({
  lista,
}: {
  lista: { id: string; name: string; description: string | null; visibility: (typeof NIVELES_VISIBILIDAD)[number] };
}) {
  const action = actualizarLista.bind(null, lista.id);

  return (
    <details className="rounded-md border border-gray-200 p-3">
      <summary className="cursor-pointer text-sm font-medium text-gray-900">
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
            defaultValue={lista.description ?? ""}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-gray-700">Visibilidad</legend>
          <div className="mt-1 flex gap-4">
            {NIVELES_VISIBILIDAD.map((v) => (
              <label key={v} className="flex items-center gap-1.5 text-sm text-gray-700">
                <input type="radio" name="visibility" value={v} defaultChecked={v === lista.visibility} />
                {ETIQUETA[v]}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="submit"
          className="self-start rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white"
        >
          Guardar
        </button>
      </form>
    </details>
  );
}
