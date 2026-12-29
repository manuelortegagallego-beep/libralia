// Apaga "Compartir mi actividad en el feed de mis contactos" del perfil.
//
// POR QUE EXISTE: desde el 14-12-2026 `profiles.share_activity` nace
// ACTIVADO (20261217000000), asi que una cuenta recien creada publica en el
// feed de sus contactos. Los scripts que no van de eso lo apagan nada mas
// registrarse, para que su ruido no se cuele en las pruebas del feed.
//
// RECONSTRUIDO EL 29-12-2026: el fichero original vivia solo en el
// scratchpad y se perdio en una limpieza; lo pedian 13 scripts y sin el no
// arrancaba ninguno. Es justo el motivo por el que la bateria deberia estar
// en el repositorio.
//
// Va por la INTERFAZ y no con la clave de servicio, a proposito: asi ejerce
// el mismo formulario que usa una persona, y no hay que averiguar que id
// tiene la sesion del navegador.
async function apagarCompartir(page, BASE) {
  await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
  const casilla = page.locator('input[name="share_activity"]');
  await casilla.waitFor({ timeout: 15000 });
  if (await casilla.isChecked()) {
    await casilla.uncheck();
    await Promise.all([
      page.waitForURL(`${BASE}/perfil`, { timeout: 20000 }).catch(() => {}),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForTimeout(400);
  }
  // Devuelve la pagina a Inicio: los scripts llaman a esto nada mas
  // registrarse y siguen comprobando `Hola, <usuario>`, que esta en `/`.
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
}

// Se exporta la funcion SUELTA (no dentro de un objeto): los 13 scripts la
// piden con `const apagarCompartir = require('./apagar-compartir')`.
module.exports = apagarCompartir;
module.exports.apagarCompartir = apagarCompartir;
