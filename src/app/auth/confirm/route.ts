import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { cumplirInvitacionPendiente } from '@/lib/invitacion-servidor'

// Canjea el enlace de un correo de Auth (recuperar contraseña, confirmar el
// alta) por una sesión.
//
// POR QUÉ EXISTE, si ya hay un /auth/callback. Las plantillas usaban
// `{{ .ConfirmationURL }}`, que apunta a `<proyecto>.supabase.co/auth/v1/...`
// y solo después devuelve aquí. Eso se VE en el correo, y en uno de
// contraseña un dominio que el usuario no reconoce tiene la pinta exacta de
// un phishing; los filtros antispam también penalizan que el remitente
// (libbook.es) y el enlace (supabase.co) no tengan nada que ver. Con
// `{{ .TokenHash }}` el enlace se construye contra nuestro propio dominio y
// es esta ruta la que valida el token.
//
// Y DE PASO ARREGLA ALGO REAL: el camino de /auth/callback usa PKCE, cuyo
// verificador vive en una cookie del navegador que pidió el enlace. Abrir el
// correo en el móvil, habiéndolo pedido en el portátil, fallaba. `verifyOtp`
// con el token_hash no necesita esa cookie, así que el enlace funciona desde
// cualquier aparato, que es como se usa el correo de verdad.
//
// /auth/callback NO se retira: Google sigue volviendo por allí con un
// `code`, que es otro mecanismo.

// Los tipos que Supabase puede poner en el enlace. Se comprueba contra esta
// lista en vez de pasar lo que venga: `type` sale de la URL, y verifyOtp es
// lo que abre la sesión.
const TIPOS = ['recovery', 'signup', 'email', 'email_change', 'magiclink', 'invite'] as const
type Tipo = (typeof TIPOS)[number]

function tipoValido(valor: string | null): valor is Tipo {
  return valor !== null && (TIPOS as readonly string[]).includes(valor)
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const tokenHash = searchParams.get('token_hash')
  const tipo = searchParams.get('type')

  if (!tokenHash || !tipoValido(tipo)) {
    return NextResponse.redirect(`${origin}/login?error=enlace`)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })

  if (error) {
    // Caducado, ya usado, o manipulado. No se distingue cuál a propósito:
    // decir "ya se ha usado" confirmaría que el token existió.
    return NextResponse.redirect(`${origin}/login?error=enlace`)
  }

  // Recuperar contraseña: al formulario para elegirla. Ya no hace falta la
  // cookie `libbook_recuperando` para saberlo, porque el tipo viaja en la
  // propia URL (ver src/lib/recuperacion.ts).
  if (tipo === 'recovery') {
    return NextResponse.redirect(`${origin}/cuenta/clave`)
  }

  // Alta confirmada: es ahora cuando hay sesión por primera vez, así que es
  // ahora cuando se puede firmar una solicitud de contacto pendiente.
  // Por aquí solo llegan altas con email, que ya eligieron nombre de usuario
  // en el formulario; quien entra con Google pasa por /auth/callback y por
  // /bienvenida.
  await cumplirInvitacionPendiente()
  // Al segundo paso de la bienvenida (31-12-2026): quien se registra con
  // correo ya eligió nombre en el formulario, así que se salta el primero,
  // pero el paso que de verdad falta —añadir el primer libro— es el mismo
  // para los tres caminos de alta (§8).
  return NextResponse.redirect(`${origin}/bienvenida?nuevo=1`)
}
