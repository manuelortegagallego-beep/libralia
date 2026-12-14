import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { cumplirInvitacionPendiente } from '@/lib/invitacion-servidor'
import { hayRecuperacionEnCurso, olvidarRecuperacion } from '@/lib/recuperacion'
import { usuarioAutomatico } from '@/lib/usuario'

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

      // Quien acaba de entrar con Google no ha elegido nombre de usuario:
      // antes de nada se le manda a elegirlo. La invitación se cumple allí,
      // no aquí, para que su solicitud no llegue firmada con un nombre
      // automático.
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        const { data: perfil } = await supabase
          .from('profiles')
          .select('username')
          .eq('id', user.id)
          .maybeSingle()
        if (perfil && usuarioAutomatico(user.id, perfil.username)) {
          return NextResponse.redirect(`${origin}/bienvenida`)
        }
      }

      // Entrar con Google también cuenta como llegar: si había una
      // invitación pendiente, se cumple aquí.
      await cumplirInvitacionPendiente()
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=google`)
}
