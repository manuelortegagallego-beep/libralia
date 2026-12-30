import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { CuentaForm } from './cuenta-form'
import { Pantalla, tabsPerfil } from '@/components/pantalla'
import { esCorreoDeInstagram } from '@/lib/instagram/constantes'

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
    .select('username, instagram_username')
    .eq('id', user.id)
    .single()

  // Quien entró con Instagram no tiene correo de verdad: el suyo es
  // sintético. Se le enseña su cuenta de Instagram, que es con lo que entra,
  // y no una dirección que no existe y que además no puede usar para nada.
  const porInstagram = esCorreoDeInstagram(user.email)

  return (
    <CuentaForm
      username={profile?.username ?? ''}
      email={user.email ?? ''}
      instagram={porInstagram ? (profile?.instagram_username ?? null) : null}
    />
  )
}
