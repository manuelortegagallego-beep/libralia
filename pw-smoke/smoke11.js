require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `alice_${rand}`;
const aliceEmail = `${aliceUser}@gmail.com`;
const bobUser = `bob_${rand}`;
const bobEmail = `${bobUser}@gmail.com`;
const password = 'ClaveSegura123';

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

  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
  }

  try {
    await registrar(aliceUser, aliceEmail);
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 10000 });
    await registrar(bobUser, bobEmail);

    // Bob busca a Alice, le envía solicitud (así puede ver su perfil) y la reporta.
    await pedirContacto(page, BASE, aliceUser);

    await page.click('button:has-text("Reportar")');
    await page.fill('#reason', 'Comportamiento de prueba a reportar.');
    await page.click('button:has-text("Enviar reporte")');
    // Desde el 17-12-2026 no redirige: se queda y ofrece bloquear también.
    // (El `waitForURL` de antes volvía al instante, porque ya estábamos en
    // esa URL, así que no esperaba nada.)
    await page.waitForSelector('text=Reporte enviado', { timeout: 15000 });
    const body = await page.innerText('body');
    if (body.includes('No se ha podido enviar el reporte')) {
      throw new Error('El reporte no se ha podido enviar');
    }
    await shot('37-reporte-enviado');

    console.log('OK: reportar un perfil funcionó.');
    console.log('alice:', aliceUser, '| bob:', bobUser);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR11-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
