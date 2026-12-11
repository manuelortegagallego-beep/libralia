'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export type CuentaState = { error?: string } | undefined

export async function borrarCuenta(
  _prevState: CuentaState,
  formData: FormData
): Promise<CuentaState> {
  const confirmacion = String(formData.get('confirmacion') ?? '').trim()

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

  if (!profile || confirmacion !== profile.username) {
    return { error: 'Escribe tu nombre de usuario exactamente para confirmar.' }
  }

  const admin = createAdminClient()
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) {
    return { error: 'No se ha podido borrar la cuenta. Inténtalo de nuevo.' }
  }

  await supabase.auth.signOut()
  redirect('/')
}
