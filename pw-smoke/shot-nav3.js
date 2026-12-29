require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `nav3_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const shots = [];

  async function shot(name) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
    await shot('n3-01-inicio');

    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="Mis lecturas"');
    await shot('n3-02-biblioteca-lecturas');

    await page.click('text="Pendientes"');
    await page.waitForURL(/estado=pendientes/);
    await shot('n3-03-biblioteca-pendientes');

    await page.click('text="Quiero"');
    await page.waitForURL(/estado=quiero/);
    await shot('n3-04-biblioteca-quiero');

    await page.goto(`${BASE}/buscar`, { waitUntil: 'networkidle' });
    await shot('n3-05-buscar');

    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="Actividad"');
    await shot('n3-06-actividad');

    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="Mi perfil"');
    await shot('n3-07-perfil');

    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="Cerrar sesión"');
    await shot('n3-08-cuenta');

    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await shot('n3-09-contactos');

    await page.goto(`${BASE}/estadisticas`, { waitUntil: 'networkidle' });
    await shot('n3-10-estadisticas');

    await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    await shot('n3-11-isbn');

    console.log('OK: navegación nueva capturada.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERRORn3-estado-final');
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
