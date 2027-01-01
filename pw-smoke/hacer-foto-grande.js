// Una foto de 12 MP y un fichero que NO es una imagen, para la prueba de la
// foto de perfil.
//
// POR QUE ESTA AQUI Y NO EN EL SCRATCHPAD: lo mismo que `hacer-ean13-png.js`.
// Vivia sin versionar y `smoke30` moria con "Cannot find module", que no dice
// nada de fotos.
//
//   node pw-smoke/hacer-foto-grande.js <grande.png> <no-es-imagen.jpg>
//
// Los 12 MP no son capricho: es lo que da la camara de un movil corriente, y
// es el caso que tumbaba `createImageBitmap` por memoria (§4.14). Con una
// imagen pequena la prueba no probaria lo que dice probar.

const { chromium } = require('playwright');
const fs = require('fs');

async function hacer(grande, falsa) {
  const navegador = await chromium.launch();
  const page = await navegador.newPage();
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 4000;
    c.height = 3000; // 12 MP
    const x = c.getContext('2d');
    // Con un relleno liso el PNG se comprime casi a nada y no pesaria lo que
    // pesa una foto. Con degradado y formas se parece mas a una de verdad.
    const g = x.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, '#FDEFE2');
    g.addColorStop(0.5, '#5B3FE0');
    g.addColorStop(1, '#2B2440');
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 1200; i += 1) {
      x.fillStyle = `hsl(${(i * 37) % 360} 70% ${30 + ((i * 13) % 50)}%)`;
      x.beginPath();
      x.arc((i * 997) % c.width, (i * 613) % c.height, 15 + ((i * 7) % 90), 0, Math.PI * 2);
      x.fill();
    }
    return c.toDataURL('image/png');
  });
  await navegador.close();
  fs.writeFileSync(grande, Buffer.from(dataUrl.split(',')[1], 'base64'));

  // Extension de imagen y bytes que no lo son: es lo que prueba que el
  // mensaje de error sale del contenido y no de como se llame el fichero.
  fs.writeFileSync(falsa, 'Esto no es una imagen, por mucho que acabe en .jpg.\n');
  return { grande, falsa };
}

if (require.main === module) {
  const [, , grande, falsa] = process.argv;
  if (!grande || !falsa) throw new Error('Faltan las rutas de salida');
  hacer(grande, falsa).then(() =>
    console.log(
      `foto de 12 MP: ${(fs.statSync(grande).size / 1024 / 1024).toFixed(1)} MB`,
    ),
  );
}

module.exports = { hacer };
