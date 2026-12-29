require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `homecheck_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  try {
    await registrar(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
    await page.screenshot({
      path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/home-logueado.png',
    });
    console.log('OK: home logueada capturada.');
  } finally {
    await browser.close();
  }
})();
