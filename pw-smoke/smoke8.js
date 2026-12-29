require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro con nota personal ${rand}`;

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

    // 1. Alta de libro marcado como "Leído", con reseña pública y nota privada
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });

    await page.fill('#review', 'Reseña pública: me ha gustado mucho.');
    await page.fill('#personal_note', 'Nota privada: me recordó a mi abuela.');
    // La visibilidad por defecto del perfil es "contacts" desde el
    // 13-12-2026; la nota personal debe ser invisible para otros pase lo que
    // pase, así que no hace falta forzar otra visibilidad aquí.
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 10000 });
    await page.waitForSelector('textarea[name="review"]', { timeout: 10000 });

    const body = await page.innerText('body');
    if ((await page.inputValue('#review')) !== 'Reseña pública: me ha gustado mucho.') {
      throw new Error('No se ve la reseña pública');
    }
    if ((await page.inputValue('#personal_note')) !== 'Nota privada: me recordó a mi abuela.') {
      throw new Error('No se ve la nota personal');
    }
    if (!body.includes('Nota personal')) {
      throw new Error('La nota personal no está marcada como tal');
    }
    await shot('29-ficha-con-nota-personal');

    // 2. La nota personal debe seguir viéndose (solo para el dueño) tras
    //    recargar la página, independientemente de que la lectura sea pública.
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#personal_note', { timeout: 10000 });
    if ((await page.inputValue('#personal_note')) !== 'Nota privada: me recordó a mi abuela.') {
      throw new Error('La nota personal desaparece al recargar');
    }

    console.log('OK: nota personal (texto libre, siempre privada) funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR8-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
