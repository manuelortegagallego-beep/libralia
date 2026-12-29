require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Pajaros de fuego ${rand}`;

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
    // 0. Crear cuenta y un libro de referencia
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="lo_quiero"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });

    // 1. Buscar por una parte del título debe encontrarlo
    await page.goto(`${BASE}/buscar`, { waitUntil: 'networkidle' });
    await page.fill('input[name="q"]', 'Pajaros de fuego');
    await page.click('button:has-text("Buscar")');
    await page.waitForURL(/\/buscar\?q=/, { timeout: 10000 });
    await page.waitForSelector(`text=${titulo}`, { timeout: 10000 });
    await shot('15-buscar-con-resultado');

    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 10000 }),
      page.click(`text=${titulo}`),
    ]);
    const fichaBody = await page.innerText('body');
    if (!fichaBody.includes(titulo)) {
      throw new Error('El resultado de búsqueda no llevó a la ficha correcta');
    }

    // 2. Buscar algo que no existe debe ofrecer el alta manual
    const inexistente = `zzqqxx${rand}vvwwyy`;
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent(inexistente)}`, {
      waitUntil: 'networkidle',
    });
    await page.waitForSelector('text="Añadirlo a mano"', { timeout: 25000 });
    await shot('16-buscar-sin-resultado');

    await Promise.all([
      page.waitForURL(/\/libros\/nuevo\?titulo=/, { timeout: 10000 }),
      page.click('text="Añadirlo a mano"'),
    ]);
    const valorTitulo = await page.inputValue('#original_title');
    if (valorTitulo !== inexistente) {
      throw new Error(
        `Esperaba que el título viniera precargado como "${inexistente}", llegó "${valorTitulo}"`
      );
    }
    await shot('17-alta-prellenada');

    console.log('OK: búsqueda con resultado + búsqueda sin resultado + alta prellenada funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR4-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
