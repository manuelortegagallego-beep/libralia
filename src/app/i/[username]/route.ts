import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { guardarInvitacion } from '@/lib/invitacion'

// Enlace de invitación: /i/{usuario}.
//
// No se comprueba aquí si ese usuario existe, y es a propósito: esta ruta la
// abre gente sin sesión, y responder distinto según exista o no convertiría
// el enlace en una forma de averiguar quién está registrado en Libbook
// (por eso `find_user_by_username` exige sesión). Si el usuario no existe,
// la invitación simplemente no hace nada al terminar el registro.
const USERNAME_RE = /^[a-z0-9_]{3,30}$/

export async function GET(
  request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const { origin } = new URL(request.url)
  const { username: crudo } = await params
  const username = decodeURIComponent(crudo).trim().toLowerCase()

  if (!USERNAME_RE.test(username)) {
    return NextResponse.redirect(`${origin}/registro`)
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Quien ya tiene sesión no necesita registrarse: empieza a seguirle en el
  // acto y se le deja en su perfil. Con un perfil público el seguimiento
  // entra ya aceptado (lo decide `private.follows_status`, no esto).
  if (user) {
    const { data } = await supabase.rpc('find_user_by_username', { p_username: username })
    const encontrado = (data as { id: string }[] | null)?.[0]
    if (encontrado) {
      // Si ya le sigue (aceptado o pendiente) la clave primaria lo rechaza:
      // no es un error que haya que enseñar, ya está hecho.
      await supabase
        .from('follows')
        .insert({ follower_id: user.id, followee_id: encontrado.id })
      return NextResponse.redirect(`${origin}/perfil/${username}`)
    }
    return NextResponse.redirect(`${origin}/contactos`)
  }

  await guardarInvitacion(username)
  return NextResponse.redirect(`${origin}/registro?invita=${username}`)
}
