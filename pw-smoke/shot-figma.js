// Captura de Actividad y de Notificaciones con reacciones y comentarios ya
// puestos, para comparar con los dos frames del Figma.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `fig_a_${rand}`;
const bob = `fig_b_${rand}`;

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 1000 } });
    return c.newPage();
  };
  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };
  const anyadir = async (page, q) => {
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent(q)}&estado=pendiente`, {
      waitUntil: 'networkidle',
    });
    await page.waitForSelector('form button:has-text("Añadir")', { timeout: 25000 });
    await page.locator('form button:has-text("Añadir")').first().click();
    await page.waitForURL(/\/libros\/|\/compartir/, { timeout: 25000 });
    if (page.url().includes('/compartir')) {
      await page.locator('button:has-text("Sí")').locator('visible=true').first().click();
      await page.waitForTimeout(2500);
    }
  };

  const pa = await ctx();
  const pb = await ctx();
  await registrar(pa, ana);
  await registrar(pb, bob);

  await anyadir(pb, 'Patria Aramburu');
  await anyadir(pb, 'Circe Madeline Miller');

  await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
  await pa.waitForTimeout(2000);
  await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
  await pb.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
  await pb.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
  await pb.waitForTimeout(2500);

  // Ana reacciona a los dos y comenta uno.
  await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
  await pa.waitForTimeout(2500);
  await pa.locator('button[aria-label="Me encanta"]').locator('visible=true').first().click();
  await pa.waitForTimeout(2000);
  await pa.locator('button[aria-label="Me gusta"]').locator('visible=true').nth(1).click();
  await pa.waitForTimeout(2000);
  await pa.locator('button:has-text("Comentar")').locator('visible=true').first().click();
  await pa
    .locator('textarea[id^="comentario-"]')
    .locator('visible=true')
    .first()
    .fill('Me recordó por qué me gustan tanto las historias sobre libros');
  await pa.locator('button:has-text("Publicar")').locator('visible=true').first().click();
  await pa.waitForTimeout(2500);

  await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
  await pa.waitForTimeout(2500);
  await pa.screenshot({ path: `${DIR}/fig-01-actividad.png`, fullPage: true });

  await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
  await pb.waitForTimeout(2500);
  await pb.screenshot({ path: `${DIR}/fig-02-notificaciones.png`, fullPage: true });

  console.log('listo');
  await browser.close();
})();
