// Comprueba que doc_complete ya NO espera a la sinopsis.
const { chromium, devices } = require('playwright');
const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });
  // Retrasa a Google 5 s: si doc_complete siguiera atado a la sinopsis, se veria.
  await ctx.route('**googleapis.com/books/**', async r => { await new Promise(s => setTimeout(s, 5000)); await r.continue(); });

  for (const SLUG of process.argv.slice(2)) {
    page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
    await page.waitForSelector('h1', { timeout: 60000 });
    const t = await page.evaluate(() => new Promise(res => {
      const t0 = performance.now(); const hit = {};
      const m = (k, c) => { if (!(k in hit) && c()) hit[k] = Math.round(performance.now() - t0); };
      const tic = () => {
        m('btn_compartir', () => [...document.querySelectorAll('button')].some(x => /Compartir/.test(x.textContent)));
        m('a_amazon', () => !!document.querySelector('a[href*="amazon"]'));
        m('doc_complete', () => document.readyState === 'complete');
        m('sinopsis', () => [...document.querySelectorAll('h2')].some(h => /Sinopsis/.test(h.textContent)));
        if (performance.now() - t0 < 12000) setTimeout(tic, 80); else res(hit);
      };
      tic();
    }));
    // ¿responden los botones en cuanto el documento esta listo?
    let r = {};
    try {
      await page.tap('button:has-text("Compartir")', { timeout: 4000 });
      await page.waitForTimeout(300);
      r.compartir = await page.evaluate(() => !!document.querySelector('dialog[open]')) ? 'SI' : 'NO';
      await page.evaluate(() => document.querySelector('dialog[open]')?.close());
    } catch { r.compartir = 'FALLO'; }
    const dc = t.doc_complete ?? '-', sn = t.sinopsis ?? 'no hay';
    const desacoplado = (typeof t.sinopsis === 'number' && typeof t.doc_complete === 'number')
      ? (t.sinopsis - t.doc_complete > 1000 ? `SI (sinopsis llega ${t.sinopsis - t.doc_complete}ms DESPUES)` : 'NO - siguen juntos')
      : 'sin sinopsis que medir';
    console.log(`${SLUG.padEnd(28)} compartir=${t.btn_compartir}ms amazon=${t.a_amazon}ms doc_complete=${dc}ms sinopsis=${sn}ms`);
    console.log(`${''.padEnd(28)} desacoplado=${desacoplado}  toque compartir=${r.compartir}`);
  }
  await b.close();
})();
