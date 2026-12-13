import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { guardarInvitacion } from '@/lib/invitacion'

// Enlace de invitación: /i/{usuario}.
//
// No se comprueba aquí si ese usuario existe, y es a propósito: esta ruta la
// abre gente sin sesión, y responder distinto según exista o no convertiría
// el enlace en una forma de averiguar quién está registrado en Libralia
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

  // Quien ya tiene sesión no necesita registrarse: se manda la solicitud en
  // el acto y se le deja en el perfil de quien le invita.
  if (user) {
    const { data } = await supabase.rpc('find_user_by_username', { p_username: username })
    const encontrado = (data as { id: string }[] | null)?.[0]
    if (encontrado) {
      // Si ya hay vínculo (aceptado o pendiente) el índice único lo rechaza:
      // no es un error que haya que enseñar, ya están en contacto.
      await supabase
        .from('contacts')
        .insert({ requester_id: user.id, addressee_id: encontrado.id, status: 'pending' })
      return NextResponse.redirect(`${origin}/perfil/${username}`)
    }
    return NextResponse.redirect(`${origin}/contactos`)
  }

  await guardarInvitacion(username)
  return NextResponse.redirect(`${origin}/registro?invita=${username}`)
}
