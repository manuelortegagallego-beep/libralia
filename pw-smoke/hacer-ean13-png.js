// Dibuja un EAN-13 legible por ZXing, para la prueba del ISBN por foto.
//
// POR QUE ESTA AQUI Y NO EN EL SCRATCHPAD. Vivia alli, sin versionar, y el
// scratchpad se limpia: `smoke28` llevaba tiempo muriendo con
// "Cannot find module .../hacer-ean13-png.js", que no dice nada de ISBN ni de
// camaras. Una prueba no puede depender de un fichero que no esta en el repo.
//
//   node pw-smoke/hacer-ean13-png.js <salida.png> [isbn13]
//
// Se pinta con un <canvas> bajo Playwright, que ya esta instalado, en vez de
// anadir una libreria de imagen al proyecto (§2, el criterio de
// `hacer-iconos.js`).

const { chromium } = require('playwright');
const fs = require('fs');

// Los tres juegos de patrones del EAN-13, y la paridad del grupo izquierdo,
// que la decide el primer digito.
const L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
const PARIDAD = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

function modulos(ean) {
  if (!/^\d{13}$/.test(ean)) throw new Error(`No es un EAN-13: ${ean}`);
  const d = [...ean].map(Number);
  const par = PARIDAD[d[0]];
  let bits = '101';
  for (let i = 1; i <= 6; i += 1) bits += (par[i - 1] === 'L' ? L : G)[d[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i += 1) bits += R[d[i]];
  return `${bits}101`;
}

async function hacer(salida, ean = '9788490663950') {
  const bits = modulos(ean);
  const navegador = await chromium.launch();
  const page = await navegador.newPage();
  const dataUrl = await page.evaluate(
    ({ bits: b }) => {
      // 4 px por modulo y 10 modulos de silencio a cada lado, que es lo que
      // pide la norma: sin ese margen, ZXing no engancha el codigo.
      const ancho = 4;
      const silencio = 10 * ancho;
      const c = document.createElement('canvas');
      c.width = b.length * ancho + silencio * 2;
      c.height = 240;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#000';
      for (let i = 0; i < b.length; i += 1) {
        if (b[i] === '1') x.fillRect(silencio + i * ancho, 20, ancho, 180);
      }
      return c.toDataURL('image/png');
    },
    { bits },
  );
  await navegador.close();
  fs.writeFileSync(salida, Buffer.from(dataUrl.split(',')[1], 'base64'));
  return salida;
}

if (require.main === module) {
  const salida = process.argv[2];
  if (!salida) throw new Error('Falta la ruta de salida');
  hacer(salida, process.argv[3]).then((f) =>
    console.log(`EAN-13 escrito en ${f} (${(fs.statSync(f).size / 1024).toFixed(1)} KB)`),
  );
}

module.exports = { hacer, modulos };
