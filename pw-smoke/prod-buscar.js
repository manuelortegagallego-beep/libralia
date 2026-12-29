require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'https://libbook.app';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prod_${rand}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 20000 });

    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}&externo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="En el catálogo de Google Books"', { timeout: 30000 });
    const n = await page.locator('form button:has-text("Añadir")').count();
    await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/prod-buscar.png' });
    console.log(`OK: producción devuelve ${n} resultados de Google Books`);
    console.log('usuario de prueba creado en producción:', username);
  } catch (err) {
    console.log('FALLO:', err.message, '| url:', page.url());
    await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/ERROR-prod-buscar.png' });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
