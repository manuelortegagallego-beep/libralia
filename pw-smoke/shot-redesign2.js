require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `rd2_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const shots = [];

  async function shot(name) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });

    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot('rd2-01-actividad-vacia');

    await page.goto(`${BASE}/buscar`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await shot('rd2-02-buscar-vacio');

    await page.goto(`${BASE}/buscar?q=El+infinito+en+un+junco&estado=pendiente&externo=1`, {
      waitUntil: 'networkidle',
    });
    await page.waitForTimeout(800);
    await shot('rd2-03-buscar-resultados');

    const anadir = page.locator('button:has-text("Añadir")').first();
    if (await anadir.count()) {
      await anadir.click();
      await page.waitForTimeout(3500);
    }

    // Pasar el libro a "Leyendo" para que aparezca en Seguir leyendo.
    await page.goto(`${BASE}/biblioteca?estado=pendientes`, { waitUntil: 'networkidle' });
    const primerLibro = page.locator('ul li a').first();
    if (await primerLibro.count()) {
      await primerLibro.click();
      await page.waitForTimeout(2000);
      const leyendo = page.locator('button:has-text("Leyendo")').first();
      if (await leyendo.count()) {
        await leyendo.click();
        await page.waitForTimeout(2500);
      }
      await shot('rd2-04-ficha-actual');
    }

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await shot('rd2-05-inicio');

    console.log('OK: rediseño paso 2 capturado.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR-rd2-estado-final');
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
