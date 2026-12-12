import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PerfilForm } from './perfil-form'
import { NavInterna } from '@/components/nav-interna'
import { BarraInferior } from '@/components/barra-inferior'

export const instant = false

export default function PerfilPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6 pb-28">
      <NavInterna />

      <h1 className="text-2xl font-semibold text-[#2B2440]">Mi perfil</h1>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido />
      </Suspense>
      <BarraInferior />
    </main>
  )
}

async function Contenido() {
  // Depende de la sesión del usuario que la ve: nunca es estática.
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('username, display_name, bio, default_visibility, share_activity')
    .eq('id', user.id)
    .single()

  if (!profile) {
    redirect('/login')
  }

  return <PerfilForm profile={profile} />
}
