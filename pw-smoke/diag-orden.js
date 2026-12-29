const { chromium, devices } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'https://libralia-five.vercel.app';
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  for (const SLUG of process.argv.slice(2)) {
    page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
    await page.waitForSelector('h1', { timeout: 60000 });
    const t = await page.evaluate(() => new Promise(res => {
      const t0 = performance.now(); const hit = {};
      const marca = (k, cond) => { if (!hit[k] && cond()) hit[k] = Math.round(performance.now() - t0); };
      const tic = () => {
        marca('h1_titulo', () => !!document.querySelector('h1'));
        marca('btn_compartir', () => [...document.querySelectorAll('button')].some(x => /Compartir/.test(x.textContent)));
        marca('a_amazon', () => !!document.querySelector('a[href*="amazon"]'));
        marca('enviar_a_contacto', () => !!document.querySelector('dialog') && /contacto/i.test(document.querySelector('dialog').textContent));
        marca('sinopsis', () => [...document.querySelectorAll('h2')].some(h => /Sinopsis/.test(h.textContent)));
        marca('mi_estado', () => /Tu estado|Cargando tu biblioteca/i.test(document.body.innerText));
        marca('doc_complete', () => document.readyState === 'complete');
        if (performance.now() - t0 < 9000) setTimeout(tic, 80); else res(hit);
      };
      tic();
    }));
    const orden = Object.entries(t).sort((a, c) => a[1] - c[1]).map(([k, v]) => `${k}=${v}ms`).join('  ');
    console.log(`${SLUG}\n   ${orden}`);
  }
  await b.close();
})();
