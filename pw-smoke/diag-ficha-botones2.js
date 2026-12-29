const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const SLUG = process.argv[2] || 'el-viaje';
const rand = Math.random().toString(36).slice(2, 8);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const log = [];
  page.on('pageerror', e => log.push('PAGEERROR: ' + e.message.split('\n')[0]));
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error' || /hydrat|Hydration|did not match|Minified React error/i.test(t)) {
      log.push(m.type().toUpperCase() + ': ' + t.replace(/\s+/g, ' ').slice(0, 220));
    }
  });

  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });
  await ctx.route('**googleapis.com/books/**', async r => { await new Promise(s => setTimeout(s, 5000)); await r.continue(); });

  async function probar(etiqueta, { esperarSinopsis }) {
    log.length = 0;
    page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
    await page.waitForSelector('button:has-text("Compartir")', { timeout: 30000 });
    if (esperarSinopsis) {
      // Espera a que el Suspense se resuelva de verdad.
      await page.waitForSelector('h2:has-text("Sinopsis")', { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(600);
    }
    // 1) El enlace de Amazon: <a> puro, sin JS. ¿abre pestaña?
    let popup = 'no';
    try {
      const [p] = await Promise.all([
        page.waitForEvent('popup', { timeout: 4000 }),
        page.click('a[href*="amazon"]'),
      ]);
      popup = 'SI (' + (p.url().slice(0, 40)) + '…)';
      await p.close();
    } catch { popup = 'NO ABRE'; }
    // 2) El boton de compartir: componente de cliente.
    let dialogo = 'NO ABRE';
    try {
      await page.click('button:has-text("Compartir")', { timeout: 4000 });
      await page.waitForTimeout(400);
      if (await page.evaluate(() => !!document.querySelector('dialog[open]'))) dialogo = 'SI';
      await page.evaluate(() => document.querySelector('dialog[open]')?.close());
    } catch (e) { dialogo = 'FALLO: ' + e.message.split('\n')[0].slice(0, 90); }
    console.log(`${etiqueta.padEnd(34)} amazon=${popup.padEnd(12)} compartir=${dialogo}`);
    if (log.length) log.slice(0, 4).forEach(l => console.log('      ' + l));
  }

  await probar('A) tras llegar la sinopsis', { esperarSinopsis: true });
  await probar('B) recarga (ya cacheada)', { esperarSinopsis: true });
  await probar('C) recarga otra vez', { esperarSinopsis: true });
  await b.close();
})();
