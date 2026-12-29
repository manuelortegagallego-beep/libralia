require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 7);
const u = `fv_${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const dir = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
  try {
    await registrar(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });

    // a) Libro leído: solo debe quedar el selector de la lectura.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', `Ficha ${rand}`);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 20000 });
    await page.click('label:has-text("4,5 de 5 estrellas")');
    await page.fill('#review', 'Una reseña corta para ver la ficha.');
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir.*)?$/, { timeout: 20000 });
    if (/\/compartir/.test(page.url())) {
      await page.click('button:has-text("No, gracias")');
      await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 20000 });
    }
    await page.waitForTimeout(1500);
    const texto = await page.locator('main').first().innerText();
    console.log('"Quién ve este libro" presente:', texto.includes('Quién ve este libro'));
    console.log('"Quién ve tu reseña" presente:', texto.includes('Quién ve tu reseña'));
    console.log(
      'chips de visibilidad:',
      await page.locator('input[name="visibility"]').locator('visible=true').count()
    );
    await page.screenshot({ path: `${dir}/fv-01-ficha-leido.png`, fullPage: true });

    // b) Libro que solo quieres: ahí sí se queda su propio selector.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', `Deseado ${rand}`);
    await page.check('input[name="estado"][value="lo_quiero"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir.*)?$/, { timeout: 20000 });
    if (/\/compartir/.test(page.url())) {
      await page.click('button:has-text("No, gracias")');
      await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 20000 });
    }
    await page.waitForTimeout(1500);
    const texto2 = await page.locator('main').first().innerText();
    console.log('\nwishlist: "lo quieres o lo tienes pendiente" presente:',
      texto2.includes('lo quieres o lo tienes pendiente'));
    await page.screenshot({ path: `${dir}/fv-02-ficha-wishlist.png`, fullPage: true });
    console.log(`\n${dir}/fv-01-ficha-leido.png`);
    console.log(`${dir}/fv-02-ficha-wishlist.png`);
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
