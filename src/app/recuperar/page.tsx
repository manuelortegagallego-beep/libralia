'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { pedirRecuperacion } from '@/lib/auth-actions'
import {
  BOTON_ACCESO,
  BotonVolver,
  CAMPO_ACCESO,
  ETIQUETA_ACCESO,
  Marca,
  MarcoAcceso,
  TarjetaAcceso,
} from '@/components/acceso'

export default function RecuperarPage() {
  const [state, action, pending] = useActionState(pedirRecuperacion, undefined)

  return (
    <MarcoAcceso>
      <BotonVolver />

      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>

      <TarjetaAcceso
        titulo="Recuperar contraseña"
        subtitulo="Te mandamos un enlace para elegir una nueva."
      >
        {state?.enviado ? (
          // Se dice lo mismo exista o no esa cuenta: si no, esta pantalla
          // serviría para averiguar quién está registrado en Libralia.
          <div className="flex w-full flex-col gap-[10px]">
            <p role="status" className="text-[13px] leading-[18px] text-[#555064]">
              Si hay una cuenta con ese email, va de camino un correo con el
              enlace para cambiar la contraseña. Caduca en una hora.
            </p>
            <p className="text-[11px] leading-[14px] text-[#6B7280]">
              Mira también en la carpeta de spam.
            </p>
            <Link
              href="/login"
              className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4]`}
            >
              Volver a iniciar sesión
            </Link>
          </div>
        ) : (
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
              {pending ? 'Enviando…' : 'Enviar enlace'}
            </button>
          </form>
        )}
      </TarjetaAcceso>

      <p className="flex justify-center gap-[5px] pt-[17px] text-[13px] leading-4">
        <span className="font-medium text-[#2B2440]">¿Ya te acuerdas?</span>
        <Link href="/login" className="font-bold text-[#5B3FE0] hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </MarcoAcceso>
  )
}
