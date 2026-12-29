require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `tabs2_${rand}`;
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });

    for (const [valor, etiqueta, fichero] of [
      ['pendientes', 'Pendientes', 'n3-03-biblioteca-pendientes'],
      ['quiero', 'Quiero', 'n3-04-biblioteca-quiero'],
    ]) {
      await page.goto(`${BASE}/biblioteca?estado=${valor}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('text="Buscar un libro"');
      const activa = (await page.locator('a[aria-current="page"]').first().innerText()).trim();
      if (activa !== etiqueta) throw new Error(`activa=${activa} esperada=${etiqueta}`);
      await page.screenshot({ path: `${DIR}/${fichero}.png` });
    }
    console.log('OK');
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
