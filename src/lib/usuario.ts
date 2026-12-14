// Reglas del nombre de usuario, en un solo sitio porque las usan el registro,
// el perfil y la pantalla de elegir nombre tras entrar con Google.
//
// Ojo: este módulo lo importan componentes de cliente. No puede traer nada del
// servidor (ni el cliente admin ni claves): ver CLAUDE.md §4.10.

export const USERNAME_RE = /^[a-z0-9_]{3,30}$/

// El texto de ayuda decía "Minúsculas, números o _", que parecía exigir las
// tres cosas. Las mayúsculas tampoco son un error: se pasan a minúscula solas.
export const AYUDA_USUARIO = 'Puedes usar letras, números o «_». Entre 3 y 30 caracteres.'

export const ERROR_USUARIO =
  'El nombre de usuario debe tener entre 3 y 30 caracteres, y solo letras, números o «_».'

export const ERROR_USUARIO_OCUPADO = 'Ya hay un usuario con ese nombre. Prueba con otro.'

// Lo que el usuario escribe nunca se rechaza por llevar mayúsculas o espacios
// de más: se limpia. Se aplica igual en el navegador (según se teclea) y en el
// servidor, que es quien manda.
export function normalizarUsuario(valor: string): string {
  return valor.trim().toLowerCase()
}

// Quien entra con Google no elige nombre: el trigger private.handle_new_user
// le pone 'user_' + los diez primeros caracteres de su uuid sin guiones. Esa
// forma exacta es la que delata un nombre puesto por nosotros, así que
// podemos pedirle que elija uno de verdad sin guardar ninguna marca aparte.
export function usuarioAutomatico(userId: string, username: string): boolean {
  return username === `user_${userId.replace(/-/g, '').slice(0, 10)}`
}
