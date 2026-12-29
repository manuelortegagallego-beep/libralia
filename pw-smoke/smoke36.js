// Una cuenta nueva, y foto de la cabecera de Inicio y de la barra inferior,
// que es lo único que ha cambiado. Comprueba además que la cara lleva a
// Perfil y que la barra ya dice Contactos.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 7);
const u = `cab_${rand}`;
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errores = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 160)));

  try {
    await registrar(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
    await page.waitForSelector(`text=Hola, ${u}`, { timeout: 15000 });

    // 1. El chip ya no está.
    if ((await page.locator('text=TU ESPACIO LECTOR').count()) !== 0) {
      throw new Error('El chip "TU ESPACIO LECTOR" sigue en Inicio');
    }

    // 2. La barra inferior dice Contactos y ya no Perfil.
    const nav = page.locator('nav[aria-label="Navegación principal"]');
    for (const e of ['Inicio', 'Biblioteca', 'Buscar', 'Actividad', 'Contactos']) {
      if ((await nav.locator(`text="${e}"`).count()) === 0) {
        throw new Error(`Falta "${e}" en la barra inferior`);
      }
    }
    if ((await nav.locator('text="Perfil"').count()) !== 0) {
      throw new Error('"Perfil" sigue en la barra inferior');
    }

    await page.screenshot({ path: `${DIR}/cab-01-inicio.png` });
    await page.locator('header').first().screenshot({ path: `${DIR}/cab-02-cabecera.png` });
    await nav.screenshot({ path: `${DIR}/cab-03-barra.png` });

    // 3. La cara de la cabecera lleva a Perfil.
    await page.click('a[aria-label="Ir a mi perfil"]');
    await page.waitForURL(/\/perfil$/, { timeout: 15000 });
    await page.waitForSelector('text=Mi perfil', { timeout: 15000 });

    // 4. Y la pestaña Contactos lleva a Contactos.
    await page.click('nav[aria-label="Navegación principal"] a[href="/contactos"]');
    await page.waitForURL(/\/contactos$/, { timeout: 15000 });
    await page.waitForSelector('text=Tus contactos', { timeout: 15000 });
    await page.screenshot({ path: `${DIR}/cab-04-contactos.png` });

    // 5. Con foto, la cabecera enseña la foto y no el monograma.
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.setInputFiles('input[type="file"][accept="image/*"]', `${DIR}/foto-prueba.png`);
    await page.waitForSelector('text=Foto guardada', { timeout: 20000 });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=Hola, ${u}`, { timeout: 15000 });
    const conFoto = await page.locator('a[aria-label="Ir a mi perfil"] img').count();
    if (conFoto !== 1) throw new Error('La cabecera no enseña la foto de perfil');
    await page.locator('header').first().screenshot({ path: `${DIR}/cab-05-con-foto.png` });

    console.log('OK: cabecera de Inicio (cara a Perfil, marca a la derecha, sin chip) y barra con Contactos.');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await page.screenshot({ path: `${DIR}/cab-ERROR.png`, fullPage: true });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
