require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 7);
const user = `dia_${rand}`;
(async () => {
  const b = await chromium.launch({ args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${DIR}/ean13.y4m`,
  ]});
  const c = await b.newContext({ viewport:{width:420,height:900}, permissions: ['camera'] });
  const p = await c.newPage();
  p.on('console', (m) => console.log(`[${m.type()}]`, m.text().slice(0, 250)));
  p.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
  await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
  await p.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
  await p.locator('button:has-text("Escanear con la cámara")').locator('visible=true').first().click();
  await p.waitForTimeout(4000);
  const info = await p.evaluate(() => {
    const vs = [...document.querySelectorAll('video')];
    return vs.map((v) => ({
      w: v.videoWidth, h: v.videoHeight, paused: v.paused, t: v.currentTime,
      readyState: v.readyState, hasSrc: !!v.srcObject,
      tracks: v.srcObject ? v.srcObject.getVideoTracks().map(t => t.readyState) : [],
      rect: v.getBoundingClientRect().width,
    }));
  });
  console.log('VIDEOS:', JSON.stringify(info));
  await p.screenshot({ path: `${DIR}/diag-escaner.png`, fullPage: true });
  await b.close();
})();
