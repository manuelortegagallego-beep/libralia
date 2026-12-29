const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'https://libralia-five.vercel.app';
const SLUGS = process.argv.slice(2);
const rand = Math.random().toString(36).slice(2, 8);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const log = [];
  page.on('pageerror', e => log.push('PAGEERROR: ' + e.message.split('\n')[0].slice(0, 200)));
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error' || /hydrat|did not match|Minified React error/i.test(t)) {
      log.push(m.type().toUpperCase() + ': ' + t.replace(/\s+/g, ' ').slice(0, 240));
    }
  });

  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });
  console.log('sesion lista en produccion\n');

  async function probar(etiqueta, slug, recargar) {
    log.length = 0;
    if (recargar) await page.reload({ waitUntil: 'domcontentloaded' });
    else page.goto(`${BASE}/libros/${slug}`).catch(() => {});
    await page.waitForSelector('button:has-text("Compartir")', { timeout: 40000 });
    const t0 = Date.now();
    const haySinopsis = await page.waitForSelector('h2:has-text("Sinopsis")', { timeout: 25000 }).then(() => true).catch(() => false);
    const tardo = Date.now() - t0;
    await page.waitForTimeout(700);
    const estado = await page.evaluate(() => {
      const a = document.querySelector('a[href*="amazon"]');
      const r = a && a.getBoundingClientRect();
      const arriba = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return {
        dialogs: document.querySelectorAll('dialog').length,
        abiertos: document.querySelectorAll('dialog[open]').length,
        modales: [...document.querySelectorAll('dialog')].filter(d => d.matches(':modal')).length,
        tapaAmazon: arriba ? arriba.tagName.toLowerCase() : 'sin-boton',
        sw: !!navigator.serviceWorker && !!navigator.serviceWorker.controller,
      };
    });
    let popup = 'NO ABRE';
    try {
      const [p] = await Promise.all([page.waitForEvent('popup', { timeout: 5000 }), page.click('a[href*="amazon"]')]);
      popup = 'SI'; await p.close();
    } catch {}
    let dialogo = 'NO ABRE';
    try {
      await page.click('button:has-text("Compartir")', { timeout: 5000 });
      await page.waitForTimeout(500);
      if (await page.evaluate(() => !!document.querySelector('dialog[open]'))) dialogo = 'SI';
      await page.evaluate(() => document.querySelector('dialog[open]')?.close());
    } catch (e) { dialogo = 'FALLO'; }
    console.log(`${etiqueta.padEnd(30)} sinopsis=${haySinopsis ? (tardo + 'ms') : 'NO'}  amazon=${popup.padEnd(8)} compartir=${dialogo.padEnd(8)} ${JSON.stringify(estado)}`);
    log.slice(0, 5).forEach(l => console.log('      ' + l));
  }

  for (const s of SLUGS) {
    await probar(`FRIA ${s}`, s, false);
    await probar(`  recarga`, s, true);
  }
  await b.close();
})();
