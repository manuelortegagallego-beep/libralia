require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 7);
const usuario = `dgb_${rand}`;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  try {
    await registrar(p, BASE, { username: usuario, email: `${usuario}@gmail.com`, password: 'ClaveSegura123' });
    await p.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}&estado=pendiente`, { waitUntil: 'networkidle' });
    await p.waitForSelector('form button:has-text("Añadir")', { timeout: 25000 });
    await p.locator('form button:has-text("Añadir")').first().click();
    await p.waitForURL(/\/libros\/|\/compartir/, { timeout: 25000 });
    if (p.url().includes('/compartir')) { await p.locator('button:has-text("No")').locator('visible=true').first().click(); await p.waitForTimeout(2500); }
    const ficha = p.url().replace(/\/compartir.*$/, '');
    await p.goto(`${ficha}/leido`, { waitUntil: 'networkidle' });
    await p.waitForSelector('input[name="rating_estrellas"]', { timeout: 25000 });
    const botones = await p.locator('button[type="submit"]').allInnerTexts();
    console.log('botones submit:', JSON.stringify(botones));
    await p.locator('input[name="rating_estrellas"][value="4"]').first().check({ force: true });
    await p.fill('textarea[name="review"]', 'Prueba.');
    await p.locator('button[type="submit"]').locator('visible=true').first().click();
    await p.waitForTimeout(9000);
    console.log('URL tras 9s:', p.url());
    console.log('TEXTO:', (await p.locator('main').first().innerText()).slice(0, 700));
  } catch (e) { console.log('ERR', e.message); } finally { await b.close(); }
})();
