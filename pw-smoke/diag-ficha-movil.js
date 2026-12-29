const { chromium, devices } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'https://libralia-five.vercel.app';
const SLUG = process.argv[2];
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8,
  });
  console.log('CPU 6x lenta + 3G rapido, Pixel 7\n');

  page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
  await page.waitForSelector('button', { timeout: 60000 });
  const traza = await page.evaluate(() => new Promise(res => {
    const out = []; const t0 = performance.now();
    const tic = () => {
      const c = [...document.querySelectorAll('button')].find(x => /Compartir/.test(x.textContent));
      const r = c && c.getBoundingClientRect();
      out.push({
        ms: Math.round(performance.now() - t0),
        ancho: r ? Math.round(r.width) : null,
        y: r ? Math.round(r.top) : null,
        amazon: !!document.querySelector('a[href*="amazon"]'),
        dialogEnDom: !!document.querySelector('dialog'),
        cargando: document.readyState,
      });
      if (out.length < 70) setTimeout(tic, 150); else res(out);
    };
    tic();
  }));
  let prev = null;
  console.log('cambios en la fila de botones:');
  for (const m of traza) {
    const k = `${m.ancho}|${m.amazon}|${m.dialogEnDom}|${m.cargando}`;
    if (k !== prev) { console.log(`  t=${String(m.ms).padStart(5)}ms  compartir ancho=${m.ancho} y=${m.y}  amazon=${m.amazon}  <dialog> en DOM=${m.dialogEnDom}  doc=${m.cargando}`); prev = k; }
  }
  // Prueba de toque real sobre el boton de compartir, ya cargado todo
  await page.waitForTimeout(500);
  let r1 = 'NO';
  try { await page.tap('button:has-text("Compartir")', { timeout: 5000 }); await page.waitForTimeout(600);
    r1 = await page.evaluate(() => !!document.querySelector('dialog[open]')) ? 'SI' : 'NO'; } catch (e) { r1 = 'FALLO ' + e.message.split('\n')[0].slice(0,60); }
  console.log('\ntoque en Compartir (todo cargado) -> dialog abre:', r1);
  await b.close();
})();
