import { Suspense } from 'react'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { NuevoLibroForm } from './nuevo-libro-form'

export default function NuevoLibroPage() {
  return (
    <Suspense fallback={null}>
      <Cargado />
    </Suspense>
  )
}

async function Cargado() {
  // La lista de géneros se lee en cada petición, no en el prerenderizado
  // estático: igual que en la ficha, evita quedarse con una lista obsoleta.
  await connection()
  const supabase = await createClient()
  const { data: generos } = await supabase
    .from('genres')
    .select('id, slug, name_es')
    .order('name_es')

  return <NuevoLibroForm generos={generos ?? []} />
}
