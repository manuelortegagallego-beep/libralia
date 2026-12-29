require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro con spoilers ${rand}`;
const nuevoNombre = `Nombre Nuevo ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    // 0. Crear cuenta
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    // 1. Navegación consistente: comprobar enlaces en varias páginas
    for (const ruta of ['/', '/biblioteca', '/buscar', '/libros/nuevo', '/actividad', '/cuenta', '/perfil', '/contactos', '/estadisticas']) {
      await page.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('nav[aria-label="Navegación principal"]', { timeout: 10000 });
      const nav = page.locator('nav[aria-label="Navegación principal"]');
      for (const enlace of ['Inicio', 'Biblioteca', 'Buscar', 'Actividad', 'Contactos']) {
        const count = await nav.locator(`text="${enlace}"`).count();
        if (count === 0) {
          throw new Error(`Falta el enlace "${enlace}" en la barra inferior de ${ruta}`);
        }
      }
      // El menú superior compartía aria-label con la barra inferior: si hay
      // más de una nav, es que quedó alguno sin quitar.
      if ((await nav.count()) !== 1) {
        throw new Error(`Hay ${await nav.count()} navegaciones en ${ruta}, debería haber solo la barra inferior`);
      }
    }
    await shot('25-nav-biblioteca');

    // 2. Editar perfil
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.fill('#display_name', nuevoNombre);
    await page.fill('#bio', 'Una biografía de prueba.');
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });
    await shot('26-perfil-guardado');

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=Hola, ${nuevoNombre}`, { timeout: 10000 });

    // 3. Crear un libro marcado como leído con spoilers, y comprobar
    //    visibilidad + spoiler en "Mis lecturas"
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });

    await page.fill('#review', 'El mayordomo es el asesino.');
    await page.check('input[name="contains_spoilers"]');
    // El perfil ahora tiene default_visibility = contacts.
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 10000 });
    await page.waitForSelector('textarea[name="review"]', { timeout: 10000 });

    const bodyAntesDeRevelar = await page.innerText('body');
    if ((await page.inputValue('#review')) !== 'El mayordomo es el asesino.') {
      throw new Error('La reseña no se ha guardado en la última lectura');
    }
    if (!(await page.isChecked('input[name="contains_spoilers"]'))) {
      throw new Error('No se ha guardado la marca de spoilers');
    }
    // El toggle de visibilidad enseña dos chips; el elegido es el marcado.
    const nivelLectura = await page
      .locator('form:has(legend:has-text("Quién ve tu reseña")) input[name="visibility"]:checked')
      .locator('visible=true')
      .first()
      .getAttribute('value');
    if (nivelLectura !== 'contacts') {
      throw new Error(`La lectura debería ser "contacts", es "${nivelLectura}"`);
    }
    await shot('27-ficha-lectura-con-spoilers');

    console.log('OK: navegación, perfil, spoilers y visibilidad por lectura funcionaron.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR7-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
