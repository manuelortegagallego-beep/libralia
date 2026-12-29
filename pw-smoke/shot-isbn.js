require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `shot_${rand}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });
  await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'shot-isbn-1-buscar.png' });
  await page.fill('#isbn', '9788420412146');
  await page.click('button:has-text("Buscar")');
  await Promise.race([
    page.waitForSelector('#title', { timeout: 15000 }),
    page.waitForSelector('text=ya está en nuestro catálogo', { timeout: 15000 }),
    page.waitForSelector('text=No hemos encontrado', { timeout: 15000 }),
  ]);
  await page.screenshot({ path: 'shot-isbn-2-resultado.png', fullPage: true });
  await browser.close();
})();
