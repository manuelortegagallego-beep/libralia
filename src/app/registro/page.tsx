'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { signup } from '@/lib/auth-actions'
import { BotonGoogle } from '@/components/boton-google'
import { Marca } from '@/components/marca'
import { IlustracionBiblioteca } from '@/components/ilustracion-biblioteca'

export default function RegistroPage() {
  const [state, action, pending] = useActionState(signup, undefined)

  return (
    <main className="flex min-h-screen flex-col items-center bg-gradient-to-b from-[#FDEFE2] via-[#FAE0C7] to-[#F6D4AE] px-6 py-10">
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6">
        <Marca />
        <IlustracionBiblioteca />

        <div className="w-full">
          <BotonGoogle />
        </div>

        <div className="flex w-full items-center gap-3 text-sm text-[#2B2440]/50">
          <div className="h-px flex-1 bg-[#2B2440]/15" />
          <h1 className="font-medium">Crea tu cuenta con tu email</h1>
          <div className="h-px flex-1 bg-[#2B2440]/15" />
        </div>

        <form action={action} className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1 text-left">
            <label htmlFor="username" className="text-sm font-medium text-[#2B2440]">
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
              className="rounded-xl border border-[#E7CDA0] bg-[#FFFBF5] px-3 py-2 text-[#2B2440] focus:border-[#5B3FE0] focus:outline-none"
            />
            <p className="text-xs text-[#2B2440]/50">
              Minúsculas, números o &quot;_&quot;. Entre 3 y 30 caracteres.
            </p>
          </div>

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
              autoComplete="new-password"
              minLength={6}
              required
              className="rounded-xl border border-[#E7CDA0] bg-[#FFFBF5] px-3 py-2 text-[#2B2440] focus:border-[#5B3FE0] focus:outline-none"
            />
            <p className="text-xs text-[#2B2440]/50">Al menos 6 caracteres.</p>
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
            {pending ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
        </form>

        <p className="text-sm text-[#2B2440]/70">
          ¿Ya tienes cuenta?{' '}
          <Link href="/login" className="font-medium text-[#5B3FE0] hover:underline">
            Inicia sesión
          </Link>
        </p>
      </div>
    </main>
  )
}
