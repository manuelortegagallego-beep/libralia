// Genera las ilustraciones provisionales de los banners a partir de las que
// ya hay en el repo. Mismo truco que hacer-iconos.js: Playwright y un canvas,
// sin anadir una libreria de imagen al proyecto (CLAUDE.md §2).
const { chromium } = require('playwright');
const { writeFileSync } = require('fs');

const RAIZ = 'c:/Repositorios/Libralia/public';
const SALIDAS = [
  { de: '/img/ilustracion-home.png', a: 'banner-invitar.png' },
  { de: '/img/logo-libro.png', a: 'banner-instalar.png' },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://localhost:3000/login', { waitUntil: 'domcontentloaded' });

  for (const { de, a } of SALIDAS) {
    const dataUrl = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const L = 180;
      const c = document.createElement('canvas');
      c.width = L;
      c.height = L;
      const ctx = c.getContext('2d');
      // "contain": la ilustracion entera dentro del cuadrado, centrada, con
      // el fondo transparente. Recortar al centro cortaria las cabezas.
      const escala = Math.min(L / img.width, L / img.height);
      const w = img.width * escala;
      const h = img.height * escala;
      ctx.drawImage(img, (L - w) / 2, (L - h) / 2, w, h);
      return c.toDataURL('image/png');
    }, de);

    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    writeFileSync(`${RAIZ}/img/${a}`, bytes);
    console.log(`${a}: ${(bytes.length / 1024).toFixed(1)} KB`);
  }

  await browser.close();
})();
