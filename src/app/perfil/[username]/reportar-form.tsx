"use client";

import { useActionState, useState } from "react";
import { reportarUsuario } from "@/lib/contactos-actions";

export function ReportarForm({
  targetId,
  targetUsername,
}: {
  targetId: string;
  targetUsername: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const action = reportarUsuario.bind(null, targetId, targetUsername);
  const [state, formAction, pending] = useActionState(action, undefined);

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        Reportar
      </button>
    );
  }

  return (
    <form action={formAction} className="flex w-full flex-col gap-2 rounded-md border border-gray-200 p-3">
      <label htmlFor="reason" className="text-sm font-medium text-gray-700">
        Motivo del reporte
      </label>
      <textarea
        id="reason"
        name="reason"
        rows={3}
        maxLength={1000}
        required
        className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
      />
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Enviando…" : "Enviar reporte"}
        </button>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
