// Igual que medir-ficha pero sin esperar a las imágenes externas y
// enseñando cada muestra: la primera carga de una obra sin categoría es la
// que paga la llamada a Google Books (las siguientes la tienen cacheada 24h).

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3100';
const SIN = process.argv[2];
const rand = Math.random().toString(36).slice(2, 7);
const user = `mg_${rand}`;
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  // Las portadas externas se bloquean: aquí se mide el servidor, no Google.
  await c.route('**books.google.com/**', (r) => r.abort());
  await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });

  const medir = async (ruta, n = 4) => {
    const t = [];
    for (let i = 0; i < n; i++) {
      const a = Date.now();
      await p.goto(`${BASE}${ruta}`, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('text=Tu estado:', { timeout: 30000 });
      t.push(Date.now() - a);
    }
    return t;
  };
  console.log('ficha SIN categoría, muestras:', (await medir(`/libros/${SIN}`)).join(' / '), 'ms');
  await b.close();
})();
