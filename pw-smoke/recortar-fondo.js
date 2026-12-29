// Quita el fondo blanco de una ilustracion y la deja lista para el banner.
//
// NO es un "blanco -> transparente" global: eso agujerearia los dientes, los
// cordones de la sudadera y el jersey color crema. Es un relleno por difusion
// desde los bordes, asi que solo desaparece el blanco que CONECTA con el
// exterior. Despues recorta el marco sobrante y exporta en WebP.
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
    const W = img.width, H = img.height;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;

    const esFondo = (i) => d[i] > 243 && d[i + 1] > 243 && d[i + 2] > 243;

    // Difusion desde los cuatro bordes.
    const visto = new Uint8Array(W * H);
    const cola = [];
    for (let x = 0; x < W; x++) { cola.push(x); cola.push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { cola.push(y * W); cola.push(y * W + W - 1); }

    let cabeza = 0;
    while (cabeza < cola.length) {
      const pos = cola[cabeza++];
      if (visto[pos]) continue;
      const i = pos * 4;
      if (!esFondo(i)) continue;
      visto[pos] = 1;
      d[i + 3] = 0;
      const x = pos % W, y = (pos / W) | 0;
      if (x > 0) cola.push(pos - 1);
      if (x < W - 1) cola.push(pos + 1);
      if (y > 0) cola.push(pos - W);
      if (y < H - 1) cola.push(pos + W);
    }
    ctx.putImageData(imgData, 0, 0);

    // Recorte: el rectangulo minimo que contiene algo visible.
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (d[(y * W + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;

    const out = document.createElement('canvas');
    out.width = ancho;
    out.height = Math.round((h / w) * ancho);
    const o = out.getContext('2d');
    o.imageSmoothingQuality = 'high';
    o.drawImage(c, x0, y0, w, h, 0, 0, out.width, out.height);

    return {
      webp: out.toDataURL('image/webp', 0.9),
      recorte: { x0, y0, w, h, de: `${W}x${H}` },
      final: `${out.width}x${out.height}`,
    };
  }, ['data:image/png;base64,' + readFileSync(entrada, 'base64'), Number(anchoFinal)]);

  const bytes = Buffer.from(r.webp.split(',')[1], 'base64');
  writeFileSync(salida, bytes);
  console.log('original :', r.recorte.de);
  console.log('recortado:', `${r.recorte.w}x${r.recorte.h} desde (${r.recorte.x0},${r.recorte.y0})`);
  console.log('final    :', r.final, `- ${(bytes.length / 1024).toFixed(1)} KB`);
  await b.close();
})();
