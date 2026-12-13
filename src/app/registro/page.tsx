'use client'

import Link from 'next/link'
import { Suspense, useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import { signup } from '@/lib/auth-actions'
import { BotonGoogle } from '@/components/boton-google'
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

const AYUDA = 'text-[11px] leading-[14px] text-[#6B7280]'

export default function RegistroPage() {
  const [state, action, pending] = useActionState(signup, undefined)

  return (
    <MarcoAcceso>
      <BotonVolver />

      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>

      <TarjetaAcceso titulo="Crear cuenta" subtitulo="Empieza a guardar lo que lees.">
        <Suspense fallback={null}>
          <AvisoInvitacion />
        </Suspense>

        <BotonGoogle />

        <SeparadorAcceso>Crea tu cuenta con tu email</SeparadorAcceso>

        <form action={action} className="flex w-full flex-col gap-[10px]">
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="username" className={ETIQUETA_ACCESO}>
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
              placeholder="martalee"
              required
              className={CAMPO_ACCESO}
            />
            <p className={AYUDA}>
              Minúsculas, números o &quot;_&quot;. Entre 3 y 30 caracteres.
            </p>
          </div>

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
              autoComplete="new-password"
              minLength={6}
              placeholder="Tu contraseña"
              required
              className={CAMPO_ACCESO}
            />
            <p className={AYUDA}>Al menos 6 caracteres.</p>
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
            {pending ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
        </form>
      </TarjetaAcceso>

      <p className="flex justify-center gap-[5px] pt-[17px] text-[13px] leading-4">
        <span className="font-medium text-[#2B2440]">¿Ya tienes cuenta?</span>
        <Link href="/login" className="font-bold text-[#5B3FE0] hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </MarcoAcceso>
  )
}

// Quién te ha invitado. Sale del propio enlace, no de la base: esta pantalla
// la ve gente sin sesión, y confirmar aquí si un usuario existe serviría para
// ir probando nombres hasta dar con quién está registrado. Si no existe, la
// solicitud de contacto simplemente no se crea al terminar.
function AvisoInvitacion() {
  const invita = useSearchParams().get('invita')
  if (!invita || !/^[a-z0-9_]{3,30}$/.test(invita)) return null

  return (
    <p className="w-full rounded-xl bg-[#EDE7FB] px-[11px] py-[9px] text-[12px] leading-4 text-[#5B3FE0]">
      <span className="font-bold">@{invita}</span> te ha invitado a Libralia. En
      cuanto crees tu cuenta le mandamos tu solicitud de contacto.
    </p>
  )
}
