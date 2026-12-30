'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import { login } from '@/lib/auth-actions'
import { BotonesAcceso } from '@/components/botones-acceso'
import {
  BOTON_ACCESO,
  BotonVolver,
  CAMPO_ACCESO,
  ETIQUETA_ACCESO,
  Marca,
  MarcoAcceso,
  SeparadorAcceso,
  TarjetaAcceso,
} from '@/components/acceso'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)

  return (
    <MarcoAcceso>
      <BotonVolver />

      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>

      <TarjetaAcceso titulo="Iniciar sesión" subtitulo="Vuelve a tus próximas lecturas.">
        <BotonesAcceso />

        <Suspense fallback={null}>
          <ErrorGoogle />
        </Suspense>

        <SeparadorAcceso>Inicia sesión con tu email</SeparadorAcceso>

        <form action={action} className="flex w-full flex-col gap-[10px]">
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="email" className={ETIQUETA_ACCESO}>
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="marta@ejemplo.com"
              required
              className={CAMPO_ACCESO}
            />
          </div>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="password" className={ETIQUETA_ACCESO}>
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Tu contraseña"
              required
              className={CAMPO_ACCESO}
            />
            <Link
              href="/recuperar"
              className="self-end text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:underline"
            >
              ¿Has olvidado la contraseña?
            </Link>
          </div>

          {state?.error && (
            <p role="alert" className="text-[11px] leading-[14px] text-red-600">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0]`}
          >
            {pending ? 'Entrando…' : 'Iniciar sesión'}
          </button>
        </form>
      </TarjetaAcceso>

      <p className="flex justify-center gap-[5px] pt-[17px] text-[13px] leading-4">
        <span className="font-medium text-[#2B2440]">¿No tienes cuenta?</span>
        <Link href="/registro" className="font-bold text-[#5B3FE0] hover:underline">
          Crear cuenta
        </Link>
      </p>
    </MarcoAcceso>
  )
}

function ErrorGoogle() {
  const error = useSearchParams().get('error')

  // "enlace" lo pone /auth/callback cuando el código del correo no se puede
  // canjear: caducado, ya usado, o abierto en otro dispositivo. Vale igual
  // para el alta y para la recuperación, porque por ahí llegan las dos.
  if (error === 'enlace') {
    return (
      <p role="alert" className="text-[11px] leading-[14px] text-red-600">
        Ese enlace ya no vale: puede haber caducado, haberse usado ya o
        haberse abierto en otro dispositivo. Inicia sesión aquí abajo.
      </p>
    )
  }

  // Los de Instagram van prefijados con "ig-" y los pone nuestro propio
  // callback, que es quien abre la sesión por ese camino (30-12-2026). El
  // prefijo evita que un "usuario" o un "estado" de Instagram se confunda con
  // los de cualquier otra cosa que algún día escriba aquí.
  if (error?.startsWith('ig-')) {
    return (
      <p role="alert" className="text-[11px] leading-[14px] text-red-600">
        {ERRORES_INSTAGRAM[error.slice(3)] ??
          'No se ha podido entrar con Instagram. Inténtalo de nuevo.'}
      </p>
    )
  }

  if (error !== 'google') return null

  return (
    <p role="alert" className="text-[11px] leading-[14px] text-red-600">
      No se ha podido iniciar sesión con Google. Inténtalo de nuevo.
    </p>
  )
}

// Solo se explica lo que la persona puede arreglar. Lo demás comparte un
// mensaje genérico a propósito: un mensaje preciso sobre nuestra
// configuración solo le sirve a quien la esté sondeando desde fuera.
const ERRORES_INSTAGRAM: Record<string, string> = {
  'sin-cuenta':
    'No has compartido ninguna cuenta de Instagram. Vuelve a intentarlo y marca tu cuenta en la pantalla de Instagram. Tiene que ser profesional (de creador o de empresa).',
  cancelado: 'No has autorizado la conexión con Instagram.',
}
