'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import { login } from '@/lib/auth-actions'
import { BotonGoogle } from '@/components/boton-google'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold text-gray-900">Iniciar sesión</h1>

      <BotonGoogle />

      <Suspense fallback={null}>
        <ErrorGoogle />
      </Suspense>

      <div className="flex items-center gap-3 text-xs text-gray-400">
        <div className="h-px flex-1 bg-gray-200" />
        o con tu email
        <div className="h-px flex-1 bg-gray-200" />
      </div>

      <form action={action} className="flex flex-col gap-4">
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
            autoComplete="current-password"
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
          className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {pending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      <p className="text-sm text-gray-600">
        ¿No tienes cuenta?{' '}
        <Link href="/registro" className="font-medium text-gray-900 underline">
          Crea una
        </Link>
      </p>
    </main>
  )
}

function ErrorGoogle() {
  const searchParams = useSearchParams()
  if (searchParams.get('error') !== 'google') return null

  return (
    <p role="alert" className="text-sm text-red-600">
      No se ha podido iniciar sesión con Google. Inténtalo de nuevo.
    </p>
  )
}
