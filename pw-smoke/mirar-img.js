const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('http://localhost:3000/login', { waitUntil: 'domcontentloaded' });
  const r = await p.evaluate(async (dataUrl) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let transparentes = 0, blancos = 0;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] < 10) transparentes++;
      else if (d[i - 3] > 248 && d[i - 2] > 248 && d[i - 1] > 248) blancos++;
    }
    const total = d.length / 4;
    // Esquina superior izquierda, que es fondo seguro.
    const esq = [d[0], d[1], d[2], d[3]];
    return { w: img.width, h: img.height, total,
             pctTransparente: (100 * transparentes / total).toFixed(1),
             pctBlanco: (100 * blancos / total).toFixed(1), esq };
  }, 'data:image/png;base64,' + require('fs').readFileSync(process.argv[2], 'base64'));
  console.log(r);
  await b.close();
})();
