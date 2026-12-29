// Captura la bienvenida (marca a 61 px) y /login (43 px) para ver si
// "Libbook" cae bien en Fraunces tras el cambio de nombre (20-12-2026).
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await c.newPage();
  for (const [ruta, nombre] of [['/', 'marca-bienvenida.png'], ['/login', 'marca-login.png']]) {
    await p.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('text=Libbook', { timeout: 15000 });
    await p.screenshot({ path: nombre });
    console.log(`${ruta} -> ${nombre}`);
  }
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
