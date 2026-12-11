'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { borrarCuenta } from '@/lib/cuenta-actions'

export function CuentaForm({ username }: { username: string }) {
  const [state, action, pending] = useActionState(borrarCuenta, undefined)

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium text-gray-900">Exportar mis datos</h2>
        <p className="text-sm text-gray-600">
          Descarga en un archivo todo lo que hemos guardado de ti: tu perfil, tu
          biblioteca y tus lecturas (valoraciones y reseñas incluidas).
        </p>
        <a
          href="/cuenta/exportar"
          download
          className="self-start rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-900 hover:bg-gray-50"
        >
          Descargar mis datos
        </a>
      </section>

      <section className="flex flex-col gap-2 border-t border-gray-200 pt-6">
        <h2 className="text-lg font-medium text-red-700">Borrar mi cuenta</h2>
        <p className="text-sm text-gray-600">
          Se borrará tu perfil, tu biblioteca y todas tus lecturas. Esta acción no
          se puede deshacer.
        </p>

        <form action={action} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="confirmacion" className="text-sm font-medium text-gray-700">
              Escribe <strong>{username}</strong> para confirmar
            </label>
            <input
              id="confirmacion"
              name="confirmacion"
              type="text"
              autoComplete="off"
              required
              className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
            />
          </div>

          {state?.error && (
            <p role="alert" className="text-sm text-red-600">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="self-start rounded-md bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-50"
          >
            {pending ? 'Borrando…' : 'Borrar mi cuenta definitivamente'}
          </button>
        </form>
      </section>

      <Link href="/biblioteca" className="text-sm text-gray-500 hover:underline">
        ← Mi biblioteca
      </Link>
    </div>
  )
}
