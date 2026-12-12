"use client";

import { useActionState } from "react";
import { buscarUsuario, enviarSolicitud } from "@/lib/contactos-actions";

export function BuscarUsuarioForm() {
  const [state, formAction, pending] = useActionState(buscarUsuario, undefined);

  return (
    <div className="flex flex-col gap-2">
      <form action={formAction} className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="username" className="text-sm font-medium text-gray-700">
            Buscar por nombre de usuario
          </label>
          <input
            id="username"
            name="username"
            type="text"
            placeholder="nombre_de_usuario"
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {pending ? "Buscando…" : "Buscar"}
        </button>
      </form>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state?.resultado && (
        <div className="flex items-center justify-between rounded-md border border-gray-200 px-3 py-2">
          <span className="text-gray-900">
            {state.resultado.display_name || `@${state.resultado.username}`}
          </span>
          <form
            action={enviarSolicitud.bind(null, state.resultado.id, state.resultado.username)}
          >
            <button
              type="submit"
              className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white"
            >
              Enviar solicitud
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
