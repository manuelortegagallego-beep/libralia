import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { cumplirInvitacionPendiente } from '@/lib/invitacion-servidor'
import { hayRecuperacionEnCurso, olvidarRecuperacion } from '@/lib/recuperacion'

// Solo se admite una ruta interna: "/algo", nunca "//otro-sitio" ni una
// dirección completa. Si no, este callback sería un redirector abierto.
function destinoSeguro(next: string | null): string {
  return next && /^\/[^/\\]/.test(next) ? next : '/'
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = destinoSeguro(searchParams.get('next'))

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Vuelta del correo de recuperar contraseña: al formulario para
      // elegirla. La marca la dejó pedirRecuperacion en una cookie, porque
      // el enlace no puede traer parámetros (ver src/lib/recuperacion.ts).
      if (await hayRecuperacionEnCurso()) {
        await olvidarRecuperacion()
        return NextResponse.redirect(`${origin}/cuenta/clave`)
      }

      // Entrar con Google también cuenta como llegar: si había una
      // invitación pendiente, se cumple aquí.
      await cumplirInvitacionPendiente()
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=google`)
}
