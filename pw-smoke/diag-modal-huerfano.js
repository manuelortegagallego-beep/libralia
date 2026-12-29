const { chromium, devices } = require('playwright');
const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'https://libralia-five.vercel.app';
const rand = Math.random().toString(36).slice(2, 8);
const foto = async (p, n) => p.screenshot({ path: `MH-${n}.png` });

const radiografia = () => ({
  url: location.pathname,
  dialogs: document.querySelectorAll('dialog').length,
  abiertos: document.querySelectorAll('dialog[open]').length,
  modales: [...document.querySelectorAll('dialog')].filter(d => d.matches(':modal')).length,
  // Que hay justo encima del primer boton de la pagina
  tapando: (() => {
    const b = [...document.querySelectorAll('a,button')].find(x => /Compartir|Cómpralo|Lo he leído/.test(x.textContent));
    if (!b) return 'sin boton';
    const r = b.getBoundingClientRect();
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!e) return 'nada (fuera de vista)';
    return (e === b || b.contains(e)) ? 'LIBRE: ' + b.textContent.trim().slice(0, 20)
      : 'TAPADO por <' + e.tagName.toLowerCase() + '>';
  })(),
  inerte: document.body.matches(':has(dialog:modal)') || !!document.querySelector('dialog:modal'),
});

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });

  // ---- FALLO 2: buscador -> tarjeta -> modal -> "Ver ficha completa"
  await page.goto(`${BASE}/buscar?q=el+infinito+en+un+junco`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.locator('button[aria-haspopup="dialog"]').first().click();
  await page.waitForTimeout(700);
  console.log('1. modal abierto en /buscar :', JSON.stringify(await page.evaluate(radiografia)));
  await foto(page, '1-modal-buscar');

  await page.locator('a:has-text("Ver ficha completa")').click();
  await page.waitForTimeout(2000);
  const enFicha = await page.evaluate(radiografia);
  console.log('2. YA EN LA FICHA        :', JSON.stringify(enFicha));
  await foto(page, '2-ficha-desde-modal');

  let r = 'NO';
  try { await page.click('button:has-text("Compartir")', { timeout: 4000 }); await page.waitForTimeout(400);
    r = await page.evaluate(() => !!document.querySelector('dialog[open]')) ? 'SI' : 'NO'; } catch { r = 'FALLO'; }
  console.log('   -> boton Compartir de la ficha responde:', r);

  // ---- FALLO 1: volver atras
  await page.goBack();
  await page.waitForTimeout(2000);
  console.log('3. TRAS VOLVER ATRAS     :', JSON.stringify(await page.evaluate(radiografia)));
  await foto(page, '3-tras-volver');
  await b.close();
})();
