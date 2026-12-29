const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('https://libbook.app/login', { waitUntil: 'networkidle' });
  await page.click('button:has-text("Continuar con Google")');
  await page.waitForURL(/accounts\.google\.com/, { timeout: 15000 });
  console.log('Producción llegó a Google OK');
  await browser.close();
})();
