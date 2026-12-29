require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prev3_${rand}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });
  await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
  await page.fill('#isbn', '9780723279624'); // Ladybird Classics: Alice in Wonderland
  await page.click('button:has-text("Buscar")');
  await Promise.race([
    page.waitForSelector('#title', { timeout: 15000 }),
    page.waitForSelector('text=ya está en nuestro catálogo', { timeout: 15000 }),
  ]);
  if (await page.locator('#title').count()) {
    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 }),
      page.click('button:has-text("Guardar")'),
    ]);
  } else {
    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 }),
      page.click('a:has-text("Ver la ficha")'),
    ]);
  }
  console.log('ficha:', page.url());
  await page.click('button:has-text("Leer fragmento")');
  await page.waitForSelector('iframe', { timeout: 15000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: 'preview-4-embeddable.png' });
  const frame = page.frames().find(f => f.url().includes('books.google'));
  console.log('frame:', frame && frame.url());
  await browser.close();
})();
