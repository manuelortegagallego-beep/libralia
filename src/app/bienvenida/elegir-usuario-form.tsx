'use client'

import { useActionState, useState } from 'react'
import { elegirUsuario } from '@/lib/auth-actions'
import { AYUDA_USUARIO, normalizarUsuario } from '@/lib/usuario'
import {
  BOTON_ACCESO,
  CAMPO_ACCESO,
  ETIQUETA_ACCESO,
  Marca,
  MarcoAcceso,
  TarjetaAcceso,
} from '@/components/acceso'

// Sin barra inferior ni botón de volver: es el último paso del registro, no
// una pantalla más de la app. Hasta que no elija nombre no hay a dónde ir.
export function ElegirUsuarioForm({ sugerencia }: { sugerencia: string }) {
  const [state, action, pending] = useActionState(elegirUsuario, undefined)
  const [usuario, setUsuario] = useState(sugerencia)

  return (
    <MarcoAcceso>
      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>

      <TarjetaAcceso
        titulo="Elige tu nombre de usuario"
        subtitulo="Es con lo que te encontrarán otros lectores."
      >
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
              autoFocus
              minLength={3}
              maxLength={30}
              placeholder="martalee"
              required
              value={usuario}
              onChange={(e) => setUsuario(normalizarUsuario(e.target.value))}
              className={CAMPO_ACCESO}
            />
            <p className="text-[11px] leading-[14px] text-[#6B7280]">{AYUDA_USUARIO}</p>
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
            {pending ? 'Guardando…' : 'Continuar'}
          </button>
        </form>
      </TarjetaAcceso>
    </MarcoAcceso>
  )
}
