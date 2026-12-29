require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const BASE = 'http://localhost:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/design-login.png', fullPage: true });
  await page.goto(`${BASE}/registro`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/design-registro.png', fullPage: true });
  await browser.close();
  console.log('OK');
})();
