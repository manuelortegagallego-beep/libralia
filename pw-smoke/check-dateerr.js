require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `dt_${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', `Libro fecha ${rand}`);
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 20000 });
    const ficha = page.url();
    console.log('--- tras la ficha (pendiente) ---');
    console.log(JSON.stringify(errs, null, 1));
    errs.length = 0;

    await page.goto(`${ficha}/leido`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    console.log('--- tras /leido ---');
    console.log(JSON.stringify(errs, null, 1));
    errs.length = 0;

    await page.click('button:has-text("Guardar lectura")');
    await page.waitForTimeout(3000);
    await page.goto(ficha, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    console.log('--- tras la ficha con lectura ---');
    console.log(JSON.stringify(errs, null, 1));
  } catch (e) {
    console.log('FALLO:', e.message);
    console.log(JSON.stringify(errs, null, 1));
  } finally {
    await browser.close();
  }
})();
