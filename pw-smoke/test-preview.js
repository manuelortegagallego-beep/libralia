require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prev_${rand}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });
  // Usa el libro ya existente con ISBN 9780141439518 (Pride and Prejudice)
  await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
  await page.fill('#isbn', '9780141439518');
  await page.click('button:has-text("Buscar")');
  await page.waitForSelector('text=ya está en nuestro catálogo', { timeout: 15000 });
  await page.click('a:has-text("Ver la ficha")');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'preview-1-ficha.png' });
  await page.click('button:has-text("Leer fragmento")');
  await page.waitForSelector('iframe', { timeout: 15000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'preview-2-cargado.png' });
  await browser.close();
})();
