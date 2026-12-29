require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  await registrar(page, BASE, { username: `med_${rand}`, email: `med_${rand}@gmail.com`, password: 'ClaveSegura123' });

  for (const ruta of ['/biblioteca', '/buscar?q=patria', '/perfil']) {
    await page.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
    const m = await page.evaluate(() => {
      const main = document.querySelector('main');
      const h1 = document.querySelector('h1');
      return {
        docScrollW: document.documentElement.scrollWidth,
        bodyScrollW: document.body.scrollWidth,
        mainLeft: main?.getBoundingClientRect().left,
        mainWidth: main?.getBoundingClientRect().width,
        h1Left: h1?.getBoundingClientRect().left,
        anchos: [...document.querySelectorAll('main *')]
          .filter((e) => e.getBoundingClientRect().right > 421)
          .slice(0, 5)
          .map((e) => `${e.tagName}.${e.className}`.slice(0, 90)),
      };
    });
    console.log(ruta, JSON.stringify(m, null, 1));
  }
  await browser.close();
})();
