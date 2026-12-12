"use client";

import { quitarDeLista, borrarLista } from "@/lib/listas-actions";

export function QuitarDeListaBoton({ listId, workId }: { listId: string; workId: string }) {
  const action = quitarDeLista.bind(null, listId, workId);
  return (
    <form action={action}>
      <button type="submit" className="text-sm text-gray-500 hover:text-red-600 hover:underline">
        Quitar
      </button>
    </form>
  );
}

export function BorrarListaBoton({ listId }: { listId: string }) {
  const action = borrarLista.bind(null, listId);
  return (
    <form action={action}>
      <button
        type="submit"
        className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        Borrar lista
      </button>
    </form>
  );
}
