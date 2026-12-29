// Recorta una región de una imagen y la amplía, para poder leer un texto pequeño.
// uso: node zoom-img.js <origen> <salida> <x> <y> <w> <h> <escala>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [src, out, x, y, w, h, esc] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage();
  const b64 = await p.evaluate(async ({ dataUrl, x, y, w, h, esc }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w * esc; c.height = h * esc;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
    return { dim: [img.width, img.height], png: c.toDataURL('image/png').split(',')[1] };
  }, { dataUrl: 'data:image/png;base64,' + fs.readFileSync(src, 'base64'),
       x: +x, y: +y, w: +w, h: +h, esc: +esc });
  fs.writeFileSync(out, Buffer.from(b64.png, 'base64'));
  console.log('original', b64.dim.join('x'), '->', out);
  await b.close();
})();
