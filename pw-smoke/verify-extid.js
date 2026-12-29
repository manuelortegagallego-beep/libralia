require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `extid_${rand}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });
  await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
  await page.fill('#isbn', '9780143127741'); // Sapiens, de Harari - otro ISBN real distinto
  await page.click('button:has-text("Buscar")');
  await page.waitForSelector('#title', { timeout: 15000 });
  const titulo = await page.inputValue('#title');
  console.log('encontrado:', titulo);
  await Promise.all([
    page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 }),
    page.click('button:has-text("Guardar")'),
  ]);
  console.log('ficha:', page.url());
  await browser.close();
})();
