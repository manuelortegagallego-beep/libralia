'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { signup } from '@/lib/auth-actions'
import { BotonGoogle } from '@/components/boton-google'

export default function RegistroPage() {
  const [state, action, pending] = useActionState(signup, undefined)

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold text-gray-900">Crear cuenta</h1>

      <BotonGoogle />

      <div className="flex items-center gap-3 text-xs text-gray-400">
        <div className="h-px flex-1 bg-gray-200" />
        o con tu email
        <div className="h-px flex-1 bg-gray-200" />
      </div>

      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="username" className="text-sm font-medium text-gray-700">
            Nombre de usuario
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            minLength={3}
            maxLength={30}
            pattern="[a-z0-9_]{3,30}"
            title="Minúsculas, números o guion bajo (3 a 30 caracteres)"
            required
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
          <p className="text-xs text-gray-500">
            Minúsculas, números o &quot;_&quot;. Entre 3 y 30 caracteres.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="email" className="text-sm font-medium text-gray-700">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="text-sm font-medium text-gray-700">
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={6}
            required
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
          <p className="text-xs text-gray-500">Al menos 6 caracteres.</p>
        </div>

        {state?.error && (
          <p role="alert" className="text-sm text-red-600">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {pending ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>

      <p className="text-sm text-gray-600">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="font-medium text-gray-900 underline">
          Inicia sesión
        </Link>
      </p>
    </main>
  )
}
