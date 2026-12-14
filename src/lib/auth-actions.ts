'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { origenPublico } from '@/lib/origen'
import { cumplirInvitacionPendiente } from '@/lib/invitacion-servidor'
import { marcarRecuperacionEnCurso } from '@/lib/recuperacion'
import {
  ERROR_USUARIO,
  ERROR_USUARIO_OCUPADO,
  USERNAME_RE,
  normalizarUsuario,
} from '@/lib/usuario'

export type AuthState = { error?: string } | undefined

// Mira si el nombre ya está cogido antes de intentar el alta. Hace falta la
// clave de servicio porque quien se registra todavía no tiene sesión y las
// políticas de profiles no le dejan leer nada; se queda en el servidor, nunca
// llega al navegador (CLAUDE.md §4.10). No añade forma de enumerar usuarios
// que no diera ya el propio mensaje de error del registro.
async function usuarioOcupado(username: string): Promise<boolean> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()
  return Boolean(data)
}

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
  // Las mayúsculas no son un error: se pasan a minúscula y sigue adelante.
  const username = normalizarUsuario(String(formData.get('username') ?? ''))
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!USERNAME_RE.test(username)) {
    return { error: ERROR_USUARIO }
  }
  if (!email || !password) {
    return { error: 'Introduce tu email y una contraseña.' }
  }
  if (password.length < 6) {
    return { error: 'La contraseña debe tener al menos 6 caracteres.' }
  }

  // Si no se mira antes, el alta revienta dentro del trigger que crea el
  // perfil y Supabase solo devuelve "Database error saving new user", que no
  // se puede distinguir de cualquier otro fallo de base.
  if (await usuarioOcupado(username)) {
    return { error: ERROR_USUARIO_OCUPADO }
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

// Quien entra con Google no ha elegido nombre de usuario: el trigger le pone
// uno derivado de su uuid. Esta acción es la que lo sustituye por el que elija
// en /bienvenida, con las mismas reglas que el registro normal.
export async function elegirUsuario(
  _prevState: AuthState,
  formData: FormData
): Promise<AuthState> {
  const username = normalizarUsuario(String(formData.get('username') ?? ''))

  if (!USERNAME_RE.test(username)) {
    return { error: ERROR_USUARIO }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  if (await usuarioOcupado(username)) {
    return { error: ERROR_USUARIO_OCUPADO }
  }

  const { data: perfil } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .maybeSingle()

  const { error } = await supabase
    .from('profiles')
    .update({
      username,
      // Google no manda display_name, así que el perfil nace sin nombre
      // visible: se le pone el que acaba de elegir.
      display_name: perfil?.display_name?.trim() ? perfil.display_name : username,
    })
    .eq('id', user.id)

  if (error) {
    // La carrera (que alguien coja el nombre entre la comprobación y el
    // guardado) la corta el índice único de profiles.username.
    if (error.code === '23505') {
      return { error: ERROR_USUARIO_OCUPADO }
    }
    return { error: 'No se ha podido guardar el nombre. Inténtalo de nuevo.' }
  }

  // La invitación pendiente se cumple ahora: hasta aquí el usuario no tenía
  // un nombre de verdad con el que aparecer en los contactos de nadie.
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
