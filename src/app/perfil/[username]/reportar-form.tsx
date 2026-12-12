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
        className="rounded-full border border-gray-200 px-3 py-2 text-sm font-medium text-[#2B2440] hover:bg-gray-50"
      >
        Reportar
      </button>
    );
  }

  return (
    <form action={formAction} className="flex w-full flex-col gap-2 rounded-2xl border border-gray-100 p-3">
      <label htmlFor="reason" className="text-sm font-medium text-gray-700">
        Motivo del reporte
      </label>
      <textarea
        id="reason"
        name="reason"
        rows={3}
        maxLength={1000}
        required
        className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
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
          className="rounded-full bg-[#5B3FE0] px-3 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
        >
          {pending ? "Enviando…" : "Enviar reporte"}
        </button>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="rounded-full border border-gray-200 px-3 py-2 text-sm font-medium text-[#2B2440] hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
