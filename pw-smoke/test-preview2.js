require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prev2_${rand}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', (msg) => console.log('[console]', msg.type(), msg.text().slice(0,200)));
  await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });
  await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
  await page.fill('#isbn', '9780141439518');
  await page.click('button:has-text("Buscar")');
  await page.waitForSelector('text=ya está en nuestro catálogo', { timeout: 15000 });
  const href = await page.getAttribute('a:has-text("Ver la ficha")', 'href');
  await page.goto(`${BASE}${href}`, { waitUntil: 'networkidle' });
  await page.click('button:has-text("Leer fragmento")');
  await page.waitForSelector('iframe', { timeout: 15000 });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'preview-3-esperado.png' });
  const frame = page.frames().find(f => f.url().includes('books.google'));
  console.log('frame url:', frame && frame.url());
  await browser.close();
})();
