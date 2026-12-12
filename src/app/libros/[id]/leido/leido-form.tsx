"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registrarLectura } from "@/lib/libros-actions";

const NIVELES = ["private", "contacts", "public"] as const;
type Visibilidad = (typeof NIVELES)[number];

const ETIQUETAS: Record<Visibilidad, string> = {
  private: "Privada",
  contacts: "Solo contactos",
  public: "Pública",
};

const ESTRELLAS = ["", "0.5", "1", "1.5", "2", "2.5", "3", "3.5", "4", "4.5", "5"];

function etiquetaEstrellas(valor: string) {
  if (valor === "") return "Sin valorar";
  const n = Number(valor);
  return `${"★".repeat(Math.floor(n))}${n % 1 !== 0 ? "½" : ""} (${valor})`;
}

export function LeidoForm({
  workId,
  maxVisibilidad,
}: {
  workId: string;
  maxVisibilidad: Visibilidad;
}) {
  const action = registrarLectura.bind(null, workId);
  const [state, formAction, pending] = useActionState(action, undefined);

  const opciones = NIVELES.slice(0, NIVELES.indexOf(maxVisibilidad) + 1);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="finished_on" className="text-sm font-medium text-gray-700">
          Fecha de fin
        </label>
        <input
          id="finished_on"
          name="finished_on"
          type="date"
          defaultValue={new Date().toISOString().slice(0, 10)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="rating" className="text-sm font-medium text-gray-700">
          Valoración (opcional)
        </label>
        <select
          id="rating"
          name="rating"
          defaultValue=""
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        >
          {ESTRELLAS.map((v) => (
            <option key={v} value={v}>
              {etiquetaEstrellas(v)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="review" className="text-sm font-medium text-gray-700">
          Reseña (opcional)
        </label>
        <textarea
          id="review"
          name="review"
          rows={5}
          maxLength={10000}
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="personal_note" className="text-sm font-medium text-gray-700">
          Nota personal (opcional)
        </label>
        <textarea
          id="personal_note"
          name="personal_note"
          rows={3}
          maxLength={2000}
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
        <p className="text-xs text-gray-500">
          Solo para ti: nunca se enseña a nadie más, pase lo que pase con la
          visibilidad de la lectura.
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="contains_spoilers" />
        Contiene spoilers
      </label>

      <div className="flex flex-col gap-1">
        <label htmlFor="visibility" className="text-sm font-medium text-gray-700">
          Visibilidad de esta lectura
        </label>
        <select
          id="visibility"
          name="visibility"
          defaultValue={maxVisibilidad}
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        >
          {opciones.map((v) => (
            <option key={v} value={v}>
              {ETIQUETAS[v]}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500">
          Nunca puede ser más pública que la visibilidad del libro.
        </p>
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar lectura"}
        </button>
        <Link
          href={`/libros/${workId}`}
          className="rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-900"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
