import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { CuentaForm } from './cuenta-form'
import { Pantalla, tabsPerfil } from '@/components/pantalla'

export const instant = false

export default function CuentaPage() {
  return (
    <Pantalla titulo="Perfil" tabs={tabsPerfil('cuenta')}>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </Pantalla>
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
    .select('username')
    .eq('id', user.id)
    .single()

  return <CuentaForm username={profile?.username ?? ''} email={user.email ?? ''} />
}
