require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `scroll_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  await registrar(page, BASE, { username: username, email: email, password: password });

  await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/design-nuevo-libro-scrolled.png' });

  await browser.close();
  console.log('OK');
})();
