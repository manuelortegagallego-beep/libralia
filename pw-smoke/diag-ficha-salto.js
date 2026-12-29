const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'https://libralia-five.vercel.app';
const SLUG = process.argv[2];
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });

  page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
  await page.waitForSelector('button:has-text("Compartir")', { timeout: 40000 });
  // Muestrea la posicion de los dos botones cada 120 ms durante 6 s.
  const muestras = await page.evaluate(() => new Promise(res => {
    const out = []; const t0 = performance.now();
    const tic = () => {
      const c = document.querySelector('button');
      const a = document.querySelector('a[href*="amazon"]');
      const r = c && c.getBoundingClientRect();
      out.push({
        ms: Math.round(performance.now() - t0),
        compartirY: r ? Math.round(r.top) : null,
        amazon: !!a,
        sinopsis: !!document.querySelector('h2') && [...document.querySelectorAll('h2')].some(h => h.textContent.includes('Sinopsis')),
        alto: document.body.scrollHeight,
      });
      if (out.length < 50) setTimeout(tic, 120); else res(out);
    };
    tic();
  }));
  const ys = muestras.map(m => m.compartirY).filter(v => v !== null);
  const min = Math.min(...ys), max = Math.max(...ys);
  console.log(`boton Compartir: y va de ${min} a ${max}  -> SALTO DE ${max - min} px`);
  const cambios = [];
  for (let i = 1; i < muestras.length; i++) {
    if (muestras[i].compartirY !== muestras[i-1].compartirY || muestras[i].sinopsis !== muestras[i-1].sinopsis || muestras[i].amazon !== muestras[i-1].amazon) {
      cambios.push(`  t=${muestras[i].ms}ms y=${muestras[i].compartirY} amazon=${muestras[i].amazon} sinopsis=${muestras[i].sinopsis} altoPagina=${muestras[i].alto}`);
    }
  }
  console.log('cambios observados:'); cambios.slice(0, 12).forEach(c => console.log(c));
  await b.close();
})();
