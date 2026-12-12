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
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={entrar}
        disabled={cargando}
        className="rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-700 disabled:opacity-50"
      >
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
