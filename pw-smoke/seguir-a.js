// Seguir a alguien (01-01-2027). Sustituye a `pedir-contacto.js`.
//
// POR QUE CAMBIA. Hasta el 01-01-2027 todo vinculo era mutuo y aprobado, asi
// que establecerlo eran DOS pasos en DOS sesiones: A pedia y B aceptaba
// (CLAUDE.md §4.24). Ese helper pulsaba "Enviar solicitud", que ya no existe,
// y las quince pruebas que lo usaban iban despues a
// /contactos?tab=solicitudes a pulsar "Aceptar" — una pestaña que hoy solo se
// pinta si TU perfil es privado, porque con uno publico el trigger acepta al
// insertar y no hay nada que atender.
//
// Ahora, con un perfil publico —que es como nacen—, seguir es UN paso, UNA
// sesion y sin nadie al otro lado. Donde una prueba necesitaba que A viera lo
// de B, basta con que A siga a B.
//
//   const { seguirA, aceptarSeguidor, hacerseMutuos } = require('./seguir-a');
//
// VA AL PERFIL, NO AL BUSCADOR, al reves que el helper viejo. Aquel pasaba por
// /contactos porque era la unica via; hoy /perfil/<username> se abre hasta sin
// sesion, asi que es el camino mas corto y el que menos se acopla a una
// pantalla que no es la que la prueba quiere medir. El buscador y el
// directorio los ejerce `smoke59`, que es el suyo.

/**
 * Deja a quien tenga la sesion siguiendo a `username`.
 * Devuelve 'sigo' si el perfil era publico (aceptado al momento) o
 * 'pendiente' si era privado y queda esperando.
 */
async function seguirA(page, BASE, username, opts = {}) {
  const { timeout = 15000 } = opts;

  await page.goto(`${BASE}/perfil/${username}`, { waitUntil: 'networkidle' });

  // "Siguiendo" no contiene "Seguir" —mirese en minusculas: "siguiendo"—, asi
  // que este selector no pilla el boton de deshacer. "Seguir tambien" si, y
  // es lo que se quiere: significa que el otro ya te sigue.
  const boton = page.locator('button:has-text("Seguir")').first();
  await boton.waitFor({ timeout }).catch(() => {
    throw new Error(
      `No se ofrece seguir a @${username}: ¿ya le sigues, es tu propio perfil, o hay un bloqueo?`
    );
  });
  await boton.click();

  const hecho = page.locator('button:has-text("Siguiendo"), button:has-text("Solicitado")');
  await hecho.first().waitFor({ timeout });
  const texto = await hecho.first().innerText();
  return texto.trim() === 'Solicitado' ? 'pendiente' : 'sigo';
}

/**
 * Acepta la solicitud de `username`. Solo hace falta con el perfil propio en
 * privado: con uno publico no llega a haber solicitud.
 */
async function aceptarSeguidor(page, BASE, username, opts = {}) {
  const { timeout = 15000 } = opts;

  await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
  // Por el nombre a secas, NO por `@usuario`: la fila no siempre pinta la
  // arroba, y exigirla dejaba el helper sin encontrar una solicitud que si
  // estaba ahi.
  const fila = page.locator('li', { hasText: username }).first();
  await fila.waitFor({ timeout }).catch(() => {
    throw new Error(`No hay solicitud de @${username} que aceptar`);
  });
  await Promise.all([
    fila.waitFor({ state: 'detached', timeout }),
    fila.getByRole('button', { name: 'Aceptar' }).click(),
  ]);
}

/**
 * Pone el perfil de quien tenga la sesion en PRIVADO, que es la unica forma
 * de que un seguimiento quede pendiente y exista una solicitud que atender
 * (CLAUDE.md §4.24). El radio va oculto (`sr-only`), asi que se pulsa su
 * etiqueta; `check()` sobre un input invisible no vale.
 */
async function perfilPrivado(page, BASE, opts = {}) {
  const { timeout = 15000 } = opts;

  await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
  await page
    .locator('label:has(input[name="profile_visibility"][value="contacts"])')
    .first()
    .click();
  await page.click('button:has-text("Guardar cambios")');
  await page.waitForSelector('text=Perfil guardado.', { timeout });
}

module.exports = { seguirA, aceptarSeguidor, perfilPrivado };
