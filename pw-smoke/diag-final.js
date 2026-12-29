const { chromium, devices } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'https://libralia-five.vercel.app';
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await registrar(page, BASE, { username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123' });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  for (const [SLUG, QUE] of [[process.argv[2], 'compartir'], [process.argv[3], 'amazon']]) {
    page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
    await page.waitForSelector('button:has-text("Compartir")', { timeout: 60000 });
    const antes = await page.evaluate(() => ({ doc: document.readyState, haySinopsis: [...document.querySelectorAll('h2')].some(h => /Sinopsis/.test(h.textContent)) }));
    let res;
    if (QUE === 'compartir') {
      await page.tap('button:has-text("Compartir")').catch(() => {});
      await page.waitForTimeout(250);
      res = 'dialog abre=' + (await page.evaluate(() => !!document.querySelector('dialog[open]')) ? 'SI' : 'NO');
      await page.evaluate(() => document.querySelector('dialog[open]')?.close());
    } else {
      try {
        const [p] = await Promise.all([page.waitForEvent('popup', { timeout: 4000 }), page.tap('a[href*="amazon"]')]);
        res = 'amazon abre=SI'; await p.close();
      } catch { res = 'amazon abre=NO'; }
    }
    const despues = await page.evaluate(() => document.readyState);
    console.log(`${SLUG} | toque en ${QUE} con doc=${antes.doc} sinopsis=${antes.haySinopsis} -> ${res}   (doc al final: ${despues})`);
  }
  await b.close();
})();
