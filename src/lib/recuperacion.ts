import { cookies } from 'next/headers'

// Marca "acabo de pedir una contraseña nueva".
//
// YA NO ES EL CAMINO PRINCIPAL (21-12-2026). Desde que la plantilla del
// correo apunta a `/auth/confirm?...&type=recovery`, el tipo viaja en la
// propia URL y esta cookie no hace falta para saber a dónde ir. Se mantiene,
// y con ella la rama de /auth/callback que la lee, por dos motivos: los
// correos ya enviados con la plantilla vieja siguen llegando a /auth/callback
// y tienen que seguir funcionando, y si alguna vez se pega mal una plantilla
// en el panel, el camino viejo sigue entero. No estorba a nadie.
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
const COOKIE = 'libbook_recuperando'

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
