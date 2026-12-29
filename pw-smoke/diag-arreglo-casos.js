const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch();
  // 1) Segunda visita a una obra YA cacheada: la sinopsis debe salir del HTML
  //    del servidor, sin esperar a nada.
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const p1 = await ctx.newPage();
  await p1.goto(`${BASE}/libros/circe`, { waitUntil: 'domcontentloaded' });
  const yaEnHtml = await p1.evaluate(() => [...document.querySelectorAll('h2')].some(h => /Sinopsis/.test(h.textContent)));
  await p1.waitForTimeout(100);
  console.log('cacheada, SIN sesion -> sinopsis presente al cargar:', yaEnHtml);

  // 2) Obra FRIA y SIN SESION: no debe preguntarse a Google.
  const slugFrio = process.argv[2];
  let pidioAGoogle = false;
  const p2 = await ctx.newPage();
  p2.on('request', r => { if (/googleapis\.com\/books/.test(r.url())) pidioAGoogle = true; });
  await p2.goto(`${BASE}/libros/${slugFrio}`, { waitUntil: 'networkidle' });
  await p2.waitForTimeout(2500);
  const hay = await p2.evaluate(() => [...document.querySelectorAll('h2')].some(h => /Sinopsis/.test(h.textContent)));
  console.log(`fria "${slugFrio}", SIN sesion -> sinopsis pintada: ${hay} (se espera false)`);
  await b.close();
})();
