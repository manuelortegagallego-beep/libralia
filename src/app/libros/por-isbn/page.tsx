import { Suspense } from 'react'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PorIsbnForm } from './por-isbn-form'
import { Pantalla } from '@/components/pantalla'

export const instant = false

export default function PorIsbnPage() {
  return (
    <Pantalla titulo="Buscar por ISBN">
      <p className="text-sm text-gray-600">
        Escribe el ISBN o escanea el código de barras de la contraportada.
      </p>

      <Suspense fallback={null}>
        <Cargado />
      </Suspense>
    </Pantalla>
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
