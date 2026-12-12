'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import { login } from '@/lib/auth-actions'
import { BotonGoogle } from '@/components/boton-google'
import { Marca } from '@/components/marca'
import { IlustracionBiblioteca } from '@/components/ilustracion-biblioteca'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)

  return (
    <main className="flex min-h-screen flex-col items-center bg-gradient-to-b from-[#FDEFE2] via-[#FAE0C7] to-[#F6D4AE] px-6 py-10">
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6">
        <Marca />
        <IlustracionBiblioteca />

        <div className="flex w-full flex-col gap-3">
          <BotonGoogle />

          <Suspense fallback={null}>
            <ErrorGoogle />
          </Suspense>
        </div>

        <div className="flex w-full items-center gap-3 text-sm text-[#2B2440]/50">
          <div className="h-px flex-1 bg-[#2B2440]/15" />
          <h1 className="font-medium">Inicia sesión con tu email</h1>
          <div className="h-px flex-1 bg-[#2B2440]/15" />
        </div>

        <form action={action} className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1 text-left">
            <label htmlFor="email" className="text-sm font-medium text-[#2B2440]">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="rounded-xl border border-[#E7CDA0] bg-[#FFFBF5] px-3 py-2 text-[#2B2440] focus:border-[#5B3FE0] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1 text-left">
            <label htmlFor="password" className="text-sm font-medium text-[#2B2440]">
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="rounded-xl border border-[#E7CDA0] bg-[#FFFBF5] px-3 py-2 text-[#2B2440] focus:border-[#5B3FE0] focus:outline-none"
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
            className="rounded-full bg-[#5B3FE0] px-4 py-3 font-medium text-white transition hover:bg-[#4B32C4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0] disabled:opacity-50"
          >
            {pending ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <p className="text-sm text-[#2B2440]/70">
          ¿No tienes cuenta?{' '}
          <Link href="/registro" className="font-medium text-[#5B3FE0] hover:underline">
            Crea una
          </Link>
        </p>
      </div>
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
