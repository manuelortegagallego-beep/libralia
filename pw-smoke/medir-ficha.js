// Compara la ficha de una obra CON categoría y otra SIN, para aislar lo que
// cuesta asegurarCategorias (3 consultas + una llamada a Google Books).

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3100';
const SIN_CATEGORIA = process.argv[2];
const rand = Math.random().toString(36).slice(2, 7);
const user = `mf_${rand}`;
const mediana = (xs) => [...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });

  await p.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}&externo=1&estado=pendiente`, { waitUntil: 'networkidle' });
  await p.waitForSelector('form button:has-text("Añadir")', { timeout: 25000 });
  await p.locator('form button:has-text("Añadir")').first().click();
  await p.waitForURL(/\/libros\/[0-9a-f-]+/, { timeout: 25000 });
  const conCategoria = p.url().match(/\/libros\/[0-9a-f-]+/)[0];

  const medir = async (ruta, n = 5) => {
    const t = [];
    for (let i = 0; i < n; i++) {
      const a = Date.now();
      await p.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
      await p.waitForSelector('text=Tu estado:', { timeout: 20000 });
      t.push(Date.now() - a);
    }
    return Math.round(mediana(t));
  };
  console.log('ficha CON categoría :', await medir(conCategoria), 'ms');
  console.log('ficha SIN categoría :', await medir(`/libros/${SIN_CATEGORIA}`), 'ms');
  await b.close();
})();
