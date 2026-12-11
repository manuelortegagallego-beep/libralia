'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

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

  redirect('/')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
