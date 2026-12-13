import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ClaveForm } from './clave-form'
import { BOTON_ACCESO, Marca, MarcoAcceso, TarjetaAcceso } from '@/components/acceso'

// Aquí se aterriza desde el correo de recuperación, con la sesión que acaba
// de abrir /auth/callback: depende siempre de quién la abre.
export const instant = false

export default function ClavePage() {
  return (
    <MarcoAcceso>
      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>
      <Suspense fallback={<p className="text-xs text-[#604861]">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </MarcoAcceso>
  )
}

async function Contenido() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Sin sesión no hay nada que cambiar: o el enlace ha caducado, o ya se ha
  // usado, o alguien ha escrito la dirección a mano.
  if (!user) {
    return (
      <TarjetaAcceso titulo="Ese enlace ya no vale" subtitulo="Caduca una hora después de pedirlo.">
        <div className="flex w-full flex-col gap-[10px]">
          <p className="text-[13px] leading-[18px] text-[#555064]">
            Pide uno nuevo y vuelve a intentarlo.
          </p>
          <Link
            href="/recuperar"
            className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4]`}
          >
            Pedir otro enlace
          </Link>
        </div>
      </TarjetaAcceso>
    )
  }

  return (
    <TarjetaAcceso titulo="Nueva contraseña" subtitulo="Elige una y entras directamente.">
      <ClaveForm />
    </TarjetaAcceso>
  )
}
