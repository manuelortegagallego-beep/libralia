// Capturas de "Regálatelo" / "Regálaselo" (21-12-2026), para mirarlas antes
// de subir nada. No es una prueba: no afirma, enseña.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const yoUser = `reg_a_${rand}`;
const yoEmail = `${yoUser}@gmail.com`;
const elUser = `reg_b_${rand}`;
const elEmail = `${elUser}@gmail.com`;
const password = 'ClaveSegura123';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';

(async () => {
  const browser = await chromium.launch();
  // 390 px: la medida del Figma, que es donde esto se va a ver de verdad.
  const page = await browser.newPage({ viewport: { width: 390, height: 1100 } });
  const shots = [];

  async function shot(name) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path, fullPage: true });
    shots.push(path);
  }
  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 15000 });
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 15000 });
  }
  async function login(email) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 20000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  try {
    // El contacto, con dos libros en su lista de deseos.
    await registrar(elUser, elEmail);
    await anadirDesdeBuscar(page, BASE, 'Patria Aramburu', 'lo_quiero');
    await anadirDesdeBuscar(page, BASE, 'El infinito en un junco', 'lo_quiero');
    await logout();

    // Yo, con los mios.
    await registrar(yoUser, yoEmail);
    await anadirDesdeBuscar(page, BASE, 'La sombra del viento', 'lo_quiero');
    await anadirDesdeBuscar(page, BASE, 'Los pilares de la Tierra', 'lo_quiero');

    // 1. Mi lista: "Regálatelo".
    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Regálatelo', { timeout: 15000 });
    await shot('regalo-1-mi-lista');

    // 2. La pestaña renombrada.
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await shot('regalo-2-tab-contactos');

    // Nos hacemos contactos para poder ver su lista.
    await pedirContacto(page, BASE, elUser);
    await logout();
    await login(elEmail);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await page.click(`a:has-text("${yoUser}")`);
    await Promise.all([
      page.waitForSelector('text="Contacto"'),
      page.click('button:has-text("Aceptar")'),
    ]);
    await logout();
    await login(yoEmail);

    // 3. Su lista: "Regálaselo".
    await page.goto(`${BASE}/perfil/${elUser}?estado=quiere`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Regálaselo', { timeout: 15000 });
    await shot('regalo-3-su-lista');

    // El enlace de verdad, tal y como sale en el HTML.
    const a = page.locator('a:has-text("Regálaselo")').first();
    console.log('href :', await a.getAttribute('href'));
    console.log('rel  :', await a.getAttribute('rel'));
    console.log('target:', await a.getAttribute('target'));

    console.log('\nOK. Capturas:\n' + shots.join('\n'));
  } catch (e) {
    await shot('regalo-ERROR');
    console.error('FALLO:', e.message);
    console.error('capturas:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
