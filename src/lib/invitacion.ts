import { cookies } from 'next/headers'
import { origenPublico } from '@/lib/origen'

// Invitar a un amigo: /i/{usuario}.
//
// No hay código aleatorio ni tabla nueva. El enlace lleva el nombre de
// usuario, que ya es público en /perfil/{usuario}, y la pantalla de destino
// dice igualmente quién invita. Un código solo añadiría una columna, una
// función que se saltase el RLS de `profiles` para resolverlo y su prueba, a
// cambio de poder revocar enlaces, que nadie ha pedido.
//
// Quién invita viaja en una cookie y no en la URL: entre pinchar el enlace y
// terminar el registro hay navegaciones (crear cuenta, o ir a iniciar sesión
// si ya se tenía) en las que un parámetro se perdería.

export const COOKIE_INVITACION = 'libralia_invita'

// Una semana: de sobra para registrarse, y no se queda ahí para siempre.
const DURACION = 60 * 60 * 24 * 7

export async function guardarInvitacion(username: string): Promise<void> {
  const almacen = await cookies()
  almacen.set(COOKIE_INVITACION, username, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DURACION,
  })
}

export async function leerInvitacion(): Promise<string | null> {
  const almacen = await cookies()
  return almacen.get(COOKIE_INVITACION)?.value ?? null
}

export async function olvidarInvitacion(): Promise<void> {
  const almacen = await cookies()
  almacen.delete(COOKIE_INVITACION)
}

export async function enlaceDeInvitacion(username: string): Promise<string> {
  return `${await origenPublico()}/i/${username}`
}

// El texto que se copia o se manda por WhatsApp.
export function mensajeDeInvitacion(enlace: string): string {
  return `Sígueme en Libralia, donde guardo lo que leo: ${enlace}`
}
