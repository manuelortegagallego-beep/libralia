import { cookies } from 'next/headers'

// Marca "acabo de pedir una contraseña nueva".
//
// El enlace del correo vuelve a /auth/callback sin parámetros (si llevara
// "?next=..." habría que ampliar la lista blanca de redirecciones del
// proyecto en Supabase, y esa lista no se toca desde el código). Esta cookie
// es la que le dice al callback que lleve al formulario de la contraseña en
// vez de a la portada.
//
// Si el correo se abre en otro dispositivo, la cookie no estará y se entra
// directamente a la app, ya con sesión: desde Perfil → Mi cuenta se cambia
// la contraseña igual. Por eso esto no es la única puerta.
const COOKIE = 'libralia_recuperando'

// Corta a propósito: solo tiene que durar lo que se tarda en ir al correo.
const DURACION = 60 * 30

export async function marcarRecuperacionEnCurso(): Promise<void> {
  const almacen = await cookies()
  almacen.set(COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DURACION,
  })
}

export async function hayRecuperacionEnCurso(): Promise<boolean> {
  return (await cookies()).get(COOKIE)?.value === '1'
}

export async function olvidarRecuperacion(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}
