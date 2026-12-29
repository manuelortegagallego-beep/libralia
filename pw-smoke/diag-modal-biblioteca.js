const { chromium, devices } = require('playwright');
const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const radiografia = () => ({
  url: location.pathname,
  dialogs: document.querySelectorAll('dialog').length,
  abiertos: document.querySelectorAll('dialog[open]').length,
  modales: [...document.querySelectorAll('dialog')].filter(d => d.matches(':modal')).length,
  // ¿hay algo tapando el centro de la pantalla?
  centro: (() => { const e = document.elementFromPoint(innerWidth/2, innerHeight/2); return e ? e.tagName.toLowerCase() : 'nada'; })(),
});
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });

  // Añade un libro para que Biblioteca tenga algo
  await page.goto(`${BASE}/buscar?q=patria+aramburu`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.locator('button[aria-haspopup="dialog"]').first().click();
  await page.waitForTimeout(600);
  await page.locator('a:has-text("Lo he leído"), button:has-text("Lo he leído")').first().click();
  await page.waitForURL(/\/libros\//, { timeout: 30000 });
  await page.locator('button[type="submit"]:has-text("Guardar"), button:has-text("Guardar lectura")').first().click();
  await page.waitForTimeout(2500);

  await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.locator('button[aria-haspopup="dialog"]').first().click();
  await page.waitForTimeout(700);
  console.log('1. modal abierto en /biblioteca:', JSON.stringify(await page.evaluate(radiografia)));
  await page.locator('a:has-text("Ver ficha completa")').click();
  await page.waitForTimeout(2000);
  console.log('2. en la ficha                 :', JSON.stringify(await page.evaluate(radiografia)));
  let r='NO'; try { await page.click('button:has-text("Compartir")',{timeout:4000}); await page.waitForTimeout(400);
    r = await page.evaluate(()=>!!document.querySelector('dialog[open]'))?'SI':'NO';
    await page.evaluate(()=>document.querySelector('dialog[open]')?.close()); } catch { r='FALLO'; }
  console.log('   -> Compartir responde:', r);
  await page.goBack(); await page.waitForTimeout(2000);
  console.log('3. tras volver a /biblioteca   :', JSON.stringify(await page.evaluate(radiografia)));
  await page.screenshot({ path: 'MB-vuelta.png' });
  // ¿se puede seguir usando la biblioteca?
  let u='NO'; try { await page.locator('button[aria-haspopup="dialog"]').first().click({timeout:4000}); await page.waitForTimeout(500);
    u = await page.evaluate(()=>!!document.querySelector('dialog[open]'))?'SI':'NO'; } catch { u='FALLO'; }
  console.log('   -> se puede volver a abrir un modal:', u);
  await b.close();
})();
