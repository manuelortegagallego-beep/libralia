require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    // 1. Registro
    await registrar(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
    await shot('02-home-tras-registro');

    // 2. Logout (el email y el botón viven ahora en Perfil > Mi cuenta)
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    const bodyCuenta = await page.textContent('body');
    if (!bodyCuenta.includes(email)) {
      throw new Error(`No se ve el email (${email}) en Mi cuenta tras registrarse`);
    }
    await Promise.all([
      page.waitForURL(BASE + '/login', { timeout: 10000 }),
      page.click('button:has-text("Cerrar sesión")'),
    ]);
    await shot('03-tras-logout');

    // 3. Login de nuevo
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 15000 }),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
    await shot('04-home-tras-login');

    console.log('OK: flujo completo de registro + logout + login funcionó.');
    console.log('username probado:', username);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
