require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `diseno_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });

  async function shot(name) {
    await page.screenshot({ path: `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`, fullPage: true });
  }

  // registro
  await registrar(page, BASE, { username: username, email: email, password: password });

  // libro 1: lo_quiero
  await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
  await shot('design-nuevo-libro');
  await page.fill('#original_title', `Dune ${rand}`);
  await page.check('input[name="estado"][value="lo_quiero"]');
  await page.click('button:has-text("Guardar")');
  await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });

  // libro 2: pendiente
  await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
  await page.fill('#original_title', `1984 ${rand}`);
  await page.check('input[name="estado"][value="pendiente"]');
  await page.click('button:has-text("Guardar")');
  await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });

  // libro 3: leido
  await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
  await page.fill('#original_title', `Sapiens ${rand}`);
  await page.check('input[name="estado"][value="leido"]');
  await page.click('button:has-text("Guardar")');
  await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });
  await page.waitForSelector('#rating', { timeout: 10000 });
  await page.click('button:has-text("Guardar lectura")');
  await page.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir\?evento=leido)?$/, { timeout: 10000 });

  await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
  await shot('design-biblioteca');

  await page.goto(`${BASE}/biblioteca?estado=leido`, { waitUntil: 'networkidle' });
  await shot('design-biblioteca-filtro');

  await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Dune')}`, { waitUntil: 'networkidle' });
  await shot('design-buscar');

  console.log('OK');
  if (errors.length) console.log('ERRORS:', JSON.stringify(errors, null, 2));
  await browser.close();
})();
