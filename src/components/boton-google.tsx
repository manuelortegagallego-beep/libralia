'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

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
        className="flex w-full items-center justify-center gap-3 rounded-full bg-[#1C1B1F] px-5 py-3 font-medium text-white transition hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0] disabled:opacity-50"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
          <GoogleG />
        </span>
        {cargando ? 'Conectando…' : 'Continuar con Google'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

function GoogleG() {
  return (
    <svg viewBox="0 0 18 18" className="h-3.5 w-3.5" aria-hidden="true">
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
