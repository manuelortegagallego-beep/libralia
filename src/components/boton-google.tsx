'use client'

import Link from 'next/link'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { BOTON_ACCESO } from '@/components/acceso'

export function BotonGoogle() {
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function entrar() {
    setError(null)
    setCargando(true)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) {
      setError('No se ha podido conectar con Google. Inténtalo de nuevo.')
      setCargando(false)
    }
    // Si no hay error, el navegador ya está navegando hacia Google.
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <button
        type="button"
        onClick={entrar}
        disabled={cargando}
        className={`${BOTON_ACCESO} flex items-center justify-center gap-[9px] bg-[#201D25] text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0]`}
      >
        <GoogleG />
        {cargando ? 'Conectando…' : 'Continuar con Google'}
      </button>
      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
      {/* El aviso va DENTRO de este componente, no en cada pantalla que lo
          usa, y no es un detalle: "Continuar con Google" sale en /registro,
          en /login y en la portada, y con Supabase el PRIMER acceso con
          Google CREA la cuenta. O sea, por los tres se da de alta. Puesto
          aquí, ninguno se queda sin él, y un cuarto sitio lo heredaría solo.
          Dice "Al continuar" y no "Al crear la cuenta" porque el mismo botón
          sirve para entrar y para registrarse, y no sabemos cuál de las dos
          va a ser hasta que Google conteste. */}
      <p className="text-[11px] leading-[15px] text-[#6B7280]">
        Al continuar aceptas los{' '}
        <Link href="/terminos" className="text-[#5B3FE0] hover:underline">
          términos y condiciones
        </Link>{' '}
        y la{' '}
        <Link href="/privacidad" className="text-[#5B3FE0] hover:underline">
          política de privacidad
        </Link>
        . Debes tener al menos 14 años.
      </p>
    </div>
  )
}

function GoogleG() {
  return (
    <svg viewBox="0 0 18 18" className="h-[18px] w-[18px] flex-none" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.88 2.7-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.95v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.95 10.7a5.4 5.4 0 0 1 0-3.4V4.97H.95a9 9 0 0 0 0 8.06Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .95 4.97L3.95 7.3C4.66 5.17 6.65 3.58 9 3.58Z"
      />
    </svg>
  )
}
