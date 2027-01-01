// Dar de alta una cuenta de prueba SIN MANDAR NI UN CORREO.
//
// POR QUE EXISTE (29-12-2026, CLAUDE.md §9). Desde el 22-12-2026
// `enable_confirmations` esta ENCENDIDO: pasar por /registro deja la cuenta
// sin sesion y manda un correo de confirmacion. La bateria son 56 scripts que
// se registraban, a veces dos o tres veces cada uno (165 altas en total), con
// direcciones @gmail.com inventadas: cientos de correos REBOTADOS por el SMTP
// del titular, contra su reputacion de dominio. Por eso la bateria llevaba
// parada una semana.
//
// QUE HACE: crea la cuenta ya confirmada con la clave de servicio
// (`admin.createUser` + `email_confirm: true`, que no envia nada) y despues
// entra POR LA INTERFAZ, con el formulario de /login de verdad. O sea que lo
// unico que se deja de ejercer es el POST del formulario de alta; todo lo
// demas del camino del usuario se sigue probando igual.
//
// NO SE TOCA NI UNA LINEA DE src/. Es la decision del 21-12-2026: el flujo
// normal no necesita saber que existen las pruebas. Un primer intento de
// marcar las cuentas desde `auth-actions.ts` se revirtio entero por esto.
const { crearCuentaConfirmada } = require('./cuenta-confirmada');

/**
 * Crea la cuenta y deja la pagina con sesion iniciada en `/`.
 * Devuelve el id del usuario, por si el script lo necesita para limpiar.
 */
async function registrar(page, BASE, { username, email, password }) {
  const id = await crearCuentaConfirmada({ username, email, password });

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', email);
  await page.fill('#password', password);
  // El boton se acota AL FORMULARIO DEL CORREO, no a `button[type="submit"]`
  // a secas, que pilla el primero del DOM. En el preview ese primero es el de
  // Instagram, que va encima y se lleva la navegacion a business.facebook.com;
  // en local ni se pinta, porque ahi no esta configurado. O sea que el mismo
  // helper funcionaba en un sitio y no en el otro, y el fallo no apuntaba a la
  // causa (01-01-2027).
  await Promise.all([
    page.waitForURL(`${BASE}/`, { timeout: 25000 }),
    page.locator('form:has(#password) button[type="submit"]').click(),
  ]);
  return id;
}

module.exports = { registrar, crearCuentaConfirmada };
