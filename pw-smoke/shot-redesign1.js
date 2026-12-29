require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `rd1_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  // 390x844 es el tamaño del diseño de Figma.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const shots = [];

  async function shot(name) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 15000 });

    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="Tu biblioteca empieza aquí"', { timeout: 10000 });
    await shot('rd1-01-biblioteca-vacia');

    await page.click('text="Quiero"');
    await page.waitForURL(/estado=quiero/);
    await page.waitForTimeout(600);
    await shot('rd1-02-biblioteca-quiero-vacia');

    // Alta por catálogo para ver la lista poblada.
    await page.goto(`${BASE}/buscar?q=Patria&estado=leido&externo=1`, { waitUntil: 'networkidle' });
    await shot('rd1-03-buscar');
    const anadir = page.locator('button:has-text("Añadir")').first();
    if (await anadir.count()) {
      await anadir.click();
      await page.waitForTimeout(3000);
    }

    await page.goto(`${BASE}/buscar?q=Nada&estado=pendiente&externo=1`, { waitUntil: 'networkidle' });
    const anadir2 = page.locator('button:has-text("Añadir")').first();
    if (await anadir2.count()) {
      await anadir2.click();
      await page.waitForTimeout(3000);
    }

    await page.goto(`${BASE}/biblioteca?estado=pendientes`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot('rd1-04-biblioteca-pendientes');

    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot('rd1-05-biblioteca-lecturas');

    console.log('OK: rediseño paso 1 capturado.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR-rd1-estado-final');
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
