require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `tabs_${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });

    for (const [valor, etiqueta] of [['lecturas', 'Mis lecturas'], ['pendientes', 'Pendientes'], ['quiero', 'Quiero']]) {
      await page.goto(`${BASE}/biblioteca?estado=${valor}`, { waitUntil: 'networkidle' });
      const activa = await page.locator('a[aria-current="page"]').first().innerText();
      if (activa.trim() !== etiqueta) {
        throw new Error(`En ?estado=${valor} la pestaña activa es "${activa.trim()}", esperaba "${etiqueta}"`);
      }
    }

    // Y ahora navegando con clic, no con goto
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.click('text="Pendientes"');
    await page.waitForURL(/estado=pendientes/);
    await page.waitForFunction(
      () => document.querySelector('a[aria-current="page"]')?.textContent?.trim() === 'Pendientes',
      null,
      { timeout: 10000 }
    );
    await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/n3-03-biblioteca-pendientes.png' });

    await page.click('text="Quiero"');
    await page.waitForURL(/estado=quiero/);
    await page.waitForFunction(
      () => document.querySelector('a[aria-current="page"]')?.textContent?.trim() === 'Quiero',
      null,
      { timeout: 10000 }
    );
    await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/n3-04-biblioteca-quiero.png' });

    console.log('OK: las pestañas de Biblioteca marcan la activa correctamente.');
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
