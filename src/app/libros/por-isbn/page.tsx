import { Suspense } from 'react'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { NavInterna } from '@/components/nav-interna'
import { PorIsbnForm } from './por-isbn-form'

export const instant = false

export default function PorIsbnPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <NavInterna />

      <h1 className="text-2xl font-semibold text-gray-900">Buscar por ISBN</h1>
      <p className="text-sm text-gray-600">
        Escribe el ISBN o escanea el código de barras de la contraportada.
      </p>

      <Suspense fallback={null}>
        <Cargado />
      </Suspense>
    </main>
  )
}

async function Cargado() {
  // Igual que en la alta manual: la lista de géneros se lee en cada
  // petición, no en el prerenderizado estático.
  await connection()
  const supabase = await createClient()
  const { data: generos } = await supabase
    .from('genres')
    .select('id, slug, name_es')
    .order('name_es')

  return <PorIsbnForm generos={generos ?? []} />
}
