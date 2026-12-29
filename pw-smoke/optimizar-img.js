// Redimensiona y pasa a WebP, SIN recortar: el recorte cambiaria el encuadre
// y con el los tamanos fijos con que se pinta (h-[120px] w-[174px] en Inicio).
const { chromium } = require('playwright');
const { readFileSync, writeFileSync } = require('fs');
const [, , entrada, salida, anchoFinal] = process.argv;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('http://localhost:3000/login', { waitUntil: 'domcontentloaded' });
  const r = await p.evaluate(async ([dataUrl, ancho]) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = ancho;
    c.height = Math.round((img.height / img.width) * ancho);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    // Cuanto del original es transparente, para no romper nada sin saberlo.
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let t = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 10) t++;
    return {
      webp: c.toDataURL('image/webp', 0.9),
      de: `${img.width}x${img.height}`,
      a: `${c.width}x${c.height}`,
      pctTransparente: (100 * t / (d.length / 4)).toFixed(1),
    };
  }, ['data:image/png;base64,' + readFileSync(entrada, 'base64'), Number(anchoFinal)]);

  const bytes = Buffer.from(r.webp.split(',')[1], 'base64');
  writeFileSync(salida, bytes);
  const antes = readFileSync(entrada).length;
  console.log(`${r.de} -> ${r.a}`);
  console.log(`${(antes / 1024).toFixed(0)} KB -> ${(bytes.length / 1024).toFixed(1)} KB`);
  console.log(`transparente: ${r.pctTransparente}%`);
  await b.close();
})();
