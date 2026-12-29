// smoke46: en la ficha, "Guardar cambios" solo aparece si hay algo que
// guardar (17-12-2026), y el acuse se retira al volver a tocar el formulario.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const user = `gua_${rand}`;
const email = `${user}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro del guardado ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const shots = [];
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  const guardar = () => page.locator('button:has-text("Guardar cambios")');

  try {
    await registrar(page, BASE, { username: user, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${user}`);

    // Alta manual y lectura, para que la ficha traiga el formulario entero.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]{36}$/),
      page.click('button[type="submit"]:has-text("Guardar")'),
    ]);
    const workId = page.url().split('/').pop();
    await page.goto(`${BASE}/libros/${workId}/leido`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(`${BASE}/libros/${workId}`);

    // 1. Recién abierta la ficha no hay nada que guardar.
    await page.goto(`${BASE}/libros/${workId}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('textarea[name="review"]');
    if ((await guardar().count()) > 0) {
      throw new Error('"Guardar cambios" aparece sin haber tocado nada');
    }
    await shot('46-1-sin-cambios-sin-boton');

    // 2. Al escribir en la reseña aparece.
    await page.fill('textarea[name="review"]', 'Una reseña nueva.');
    await guardar().waitFor({ state: 'visible' });
    await shot('46-2-con-cambios-aparece');

    // 3. Guardar lo hace desaparecer y deja el acuse.
    await guardar().click();
    await page.waitForSelector('text=Cambios guardados.');
    if ((await guardar().count()) > 0) {
      throw new Error('Tras guardar, el botón sigue ahí');
    }

    // 4. Volver a tocar algo lo trae de vuelta y retira el acuse.
    await page.fill('textarea[name="personal_note"]', 'Una nota.');
    await guardar().waitFor({ state: 'visible' });
    if ((await page.locator('text=Cambios guardados.').count()) > 0) {
      throw new Error('Sigue diciendo "Cambios guardados" con cambios pendientes');
    }
    await shot('46-3-acuse-retirado');

    // 5. Y también lo despierta un control que no es de texto (las estrellas).
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('textarea[name="review"]');
    if ((await guardar().count()) > 0) {
      throw new Error('Tras recargar aparece el botón sin tocar nada');
    }
    // Los radios de estrellas van ocultos (accesibles con teclado), así que
    // se pulsa su etiqueta, como haría una persona.
    await page.locator('label:has(input[name="rating_estrellas"])').nth(7).click();
    await guardar().waitFor({ state: 'visible' });

    console.log('OK: "Guardar cambios" solo sale cuando hay cambios de verdad.');
    console.log('usuario:', user, '| obra:', workId);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR46-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
