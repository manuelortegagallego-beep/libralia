require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const u = `port_${Math.random().toString(36).slice(2, 7)}`;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  try {
    await registrar(p, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
    await p.goto(`${BASE}/buscar?q=${encodeURIComponent('El capitan Alatriste')}&estado=leido`, { waitUntil: 'networkidle' });
    await p.waitForSelector('form button:has-text("Añadir")', { timeout: 30000 });
    await p.screenshot({ path: `${DIR}/leido-resultados.png`, fullPage: true });
    // El primer resultado que SI trae portada en la lista.
    const fila = p.locator('li:has(form button:has-text("Añadir")):has(img)').first();
    console.log('resultados con portada:', await p.locator('li:has(form button:has-text("Añadir")):has(img)').count());
    await fila.locator('form button:has-text("Añadir")').click();
    await p.waitForURL(/\/libros\/[0-9a-f-]+\/leido/, { timeout: 30000 });
    await p.waitForSelector('input[name="rating_estrellas"]', { timeout: 25000 });
    await p.screenshot({ path: `${DIR}/leido-con-portada.png`, fullPage: true });
    const img = await p.locator('form img').count();
    console.log('portada en el formulario:', img > 0);
    console.log(`${DIR}/leido-con-portada.png`);
  } catch (e) { console.log('FALLO:', e.message); process.exitCode = 1; }
  finally { await b.close(); }
})();
