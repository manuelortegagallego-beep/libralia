require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `dbg_${rand}`;

const leer = (page) =>
  page.locator('input[name="default_visibility"]:checked').getAttribute('value');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' || t.startsWith('[toggle]')) console.log('  ', t.slice(0, 200));
  });
  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });

    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    console.log('inicial:', await leer(page));

    await page
      .locator('label:has(input[name="default_visibility"][value="private"])')
      .first()
      .click();
    console.log('tras pulsar privado (antes de guardar):', await leer(page));

    // Pista para saber si React 19 está reiniciando el formulario tras la
    // acción: si lo hace, la biografía también vuelve a su valor de montaje.
    await page.fill('#bio', 'biografia escrita antes de guardar');
    await page.click('button:has-text("Guardar cambios")');
    for (const ms of [300, 700, 1000, 2000, 3000]) {
      await page.waitForTimeout(ms);
      console.log(
        `  +${ms}ms → visibilidad=${await leer(page)} bio="${await page.inputValue('#bio')}" ok=${await page
          .locator('text=Perfil guardado')
          .count()}`
      );
    }
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    console.log('tras recargar:', await leer(page));
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
