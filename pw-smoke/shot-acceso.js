require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const shots = [];

  async function shot(name, full) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path, fullPage: Boolean(full) });
    shots.push(path);
  }

  try {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await shot('ac-01-bienvenida');

    await page.click('a:has-text("Iniciar sesión")');
    await page.waitForURL(/\/login$/, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await shot('ac-02-login', true);

    await page.click('a:has-text("Crear cuenta")');
    await page.waitForURL(/\/registro$/, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await shot('ac-03-registro', true);

    // El botón de volver lleva a la bienvenida.
    await page.click('a[aria-label="Volver"]');
    await page.waitForURL(BASE + '/', { timeout: 20000 });
    await page.waitForTimeout(800);
    const cuerpo = await page.locator('body').innerText();
    console.log('vuelve a la bienvenida:', cuerpo.includes('Un lugar para todas tus lecturas'));

    console.log('OK: acceso capturado.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR-acceso-estado-final', true);
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
