const { chromium } = require('playwright');

const BASE = 'https://libbook.app';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${DIR}/prod-01-bienvenida.png` });

    await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${DIR}/prod-02-login.png`, fullPage: true });

    console.log('OK: producción capturada.');
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
