'use client'

import { useActionState } from 'react'
import { cambiarClave } from '@/lib/auth-actions'
import { BOTON_ACCESO, CAMPO_ACCESO, ETIQUETA_ACCESO } from '@/components/acceso'

export function ClaveForm() {
  const [state, action, pending] = useActionState(cambiarClave, undefined)

  return (
    <form action={action} className="flex w-full flex-col gap-[10px]">
      <div className="flex flex-col gap-[6px]">
        <label htmlFor="password" className={ETIQUETA_ACCESO}>
          Contraseña nueva
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          placeholder="Al menos 6 caracteres"
          required
          className={CAMPO_ACCESO}
        />
      </div>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="password2" className={ETIQUETA_ACCESO}>
          Repítela
        </label>
        <input
          id="password2"
          name="password2"
          type="password"
          autoComplete="new-password"
          minLength={6}
          placeholder="La misma otra vez"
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
        {pending ? 'Guardando…' : 'Guardar contraseña'}
      </button>
    </form>
  )
}
