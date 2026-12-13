'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { origenPublico } from '@/lib/origen'
import { cumplirInvitacionPendiente } from '@/lib/invitacion-servidor'
import { marcarRecuperacionEnCurso } from '@/lib/recuperacion'

export type AuthState = { error?: string } | undefined

const USERNAME_RE = /^[a-z0-9_]{3,30}$/

export async function login(
  _prevState: AuthState,
  formData: FormData
): Promise<AuthState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    return { error: 'Introduce tu email y tu contraseña.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    if (error.code === 'invalid_credentials') {
      return { error: 'Email o contraseña incorrectos.' }
    }
    return { error: 'No se ha podido iniciar sesión. Inténtalo de nuevo.' }
  }

  // Quien llega por un enlace de invitación pero ya tenía cuenta acaba
  // iniciando sesión, no registrándose: la invitación vale igual.
  await cumplirInvitacionPendiente()
  redirect('/')
}


export async function signup(
  _prevState: AuthState,
  formData: FormData
): Promise<AuthState> {
  const username = String(formData.get('username') ?? '')
    .trim()
    .toLowerCase()
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!USERNAME_RE.test(username)) {
    return {
      error:
        'El nombre de usuario debe tener entre 3 y 30 caracteres: solo minúsculas, números o "_".',
    }
  }
  if (!email || !password) {
    return { error: 'Introduce tu email y una contraseña.' }
  }
  if (password.length < 6) {
    return { error: 'La contraseña debe tener al menos 6 caracteres.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username, display_name: username } },
  })

  if (error) {
    if (error.code === 'user_already_exists' || error.code === 'email_exists') {
      return { error: 'Ya existe una cuenta con ese email.' }
    }
    if (error.code === 'weak_password') {
      return { error: 'Esa contraseña es demasiado débil.' }
    }
    return { error: 'No se ha podido crear la cuenta. Inténtalo de nuevo.' }
  }

  await cumplirInvitacionPendiente()
  redirect('/')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export type RecuperarState = { error?: string; enviado?: boolean } | undefined

// Pide a Supabase el correo con el enlace de recuperación.
//
// Responde siempre lo mismo, haya cuenta con ese email o no: si distinguiera
// los dos casos, cualquiera podría usar esta pantalla para averiguar quién
// está registrado en Libralia.
export async function pedirRecuperacion(
  _prevState: RecuperarState,
  formData: FormData
): Promise<RecuperarState> {
  const email = String(formData.get('email') ?? '').trim()

  if (!email.includes('@')) {
    return { error: 'Escribe tu email.' }
  }

  const supabase = await createClient()
  // El enlace vuelve a /auth/callback **sin parámetros**: Supabase compara la
  // dirección entera contra su lista blanca y añadir "?next=..." obligaría a
  // tocar la configuración del proyecto. A dónde va después lo decide el
  // propio callback, con la marca que dejamos aquí.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origenPublico()}/auth/callback`,
  })

  // Un fallo de envío (p. ej. el límite por hora del correo de Supabase) sí
  // se cuenta: callar aquí dejaría al usuario esperando un correo que no va
  // a llegar.
  if (error && error.code === 'over_email_send_rate_limit') {
    return {
      error:
        'Se han pedido demasiados correos seguidos. Espera unos minutos y vuelve a intentarlo.',
    }
  }

  await marcarRecuperacionEnCurso()
  return { enviado: true }
}

export type ClaveState = { error?: string } | undefined

// Guarda la contraseña nueva. Solo funciona con la sesión de recuperación que
// acaba de abrir el enlace del correo (o con una sesión normal, si alguien
// entra aquí a mano estando dentro).
export async function cambiarClave(
  _prevState: ClaveState,
  formData: FormData
): Promise<ClaveState> {
  const password = String(formData.get('password') ?? '')
  const repetida = String(formData.get('password2') ?? '')

  if (password.length < 6) {
    return { error: 'La contraseña debe tener al menos 6 caracteres.' }
  }
  if (password !== repetida) {
    return { error: 'Las dos contraseñas no coinciden.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      error:
        'El enlace ha caducado o ya se ha usado. Pide uno nuevo desde "¿Has olvidado la contraseña?".',
    }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    if (error.code === 'weak_password') {
      return { error: 'Esa contraseña es demasiado débil.' }
    }
    if (error.code === 'same_password') {
      return { error: 'Esa es la contraseña que ya tenías. Elige otra distinta.' }
    }
    return { error: 'No se ha podido cambiar la contraseña. Inténtalo de nuevo.' }
  }

  redirect('/?clave=cambiada')
}
