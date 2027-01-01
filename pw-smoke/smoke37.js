// Foto de perfil en un navegador que no sabe escribir WebP, que es lo que
// pasa en todo iPhone: Safari no tiene codificador de WebP para canvas y
// `toBlob` devuelve un PNG sin avisar. Aquí se finge ese navegador parcheando
// `toBlob` antes de que cargue la página, y se comprueba que la foto se
// guarda igual, en JPEG. De paso se comprueba que un navegador que sí sabe
// (Chromium) la sigue guardando en WebP.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const fs = require('fs');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const FOTO = `${DIR}/foto-prueba.png`;
const rand = Math.random().toString(36).slice(2, 7);
const errores = [];

// Un PNG 240x160 (no cuadrado, para que se vea el recorte) de color plano.
function hacerPng(ruta) {
  const zlib = require('zlib');
  const W = 240, H = 160;
  const crc = (buf) => {
    let c = ~0;
    for (const b of buf) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const chunk = (tipo, datos) => {
    const t = Buffer.from(tipo, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(Buffer.concat([t, datos])));
    return Buffer.concat([len, t, datos, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  const filas = [];
  for (let y = 0; y < H; y++) {
    const fila = Buffer.alloc(1 + W * 3);
    for (let x = 0; x < W; x++) {
      fila[1 + x * 3] = 91;
      fila[2 + x * 3] = 63;
      fila[3 + x * 3] = 224;
    }
    filas.push(fila);
  }
  fs.writeFileSync(ruta, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(filas))),
    chunk('IEND', Buffer.alloc(0)),
  ]));
}

// Lo que hace Safari: si le pides WebP, te da un PNG y se queda tan ancho.
const COMO_SAFARI = () => {
  const original = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (cb, tipo, calidad) {
    if (tipo === 'image/webp') return original.call(this, cb, 'image/png');
    return original.call(this, cb, tipo, calidad);
  };
};

(async () => {
  hacerPng(FOTO);
  const browser = await chromium.launch();

  const abrir = async (fingirSafari) => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    if (fingirSafari) await c.addInitScript(COMO_SAFARI);
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
    p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
    return p;
  };

  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };

  // Sube la foto y devuelve lo que ha quedado guardado.
  const subir = async (page) => {
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Añadir foto', { timeout: 20000 });
    await page.setInputFiles('input[type="file"][accept="image/*"]', FOTO);
    // Si falla, el aviso sale en el mismo sitio: se espera a cualquiera de
    // los dos para no quedarse colgado 30 s en el caso malo.
    // La página de edición tiene más de un role="alert", así que el fallo se
    // busca por su texto: los seis mensajes que puede dar la foto.
    const malo = page.locator(
      'text=/no ha podido convertir|No hemos podido abrir|pesa demasiado|no se ha podido preparar|no se ha podido guardar|Elige una imagen/i'
    );
    await page
      .locator('text=Foto guardada')
      .or(malo)
      .first()
      .waitFor({ timeout: 30000 });
    if (await malo.count()) {
      throw new Error(`La subida ha fallado: ${await malo.first().innerText()}`);
    }
    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    return page.evaluate(() => {
      const img = [...document.querySelectorAll('img')].find((i) => i.src.includes('/avatars/'));
      return img ? { w: img.naturalWidth, h: img.naturalHeight, src: img.src } : null;
    });
  };

  let normal, safari;
  try {
    // 1. Navegador que sabe WebP: sigue guardando WebP.
    normal = await abrir(false);
    await registrar(normal, `wbp_${rand}`);
    const a = await subir(normal);
    if (!a) throw new Error('No se ha guardado la foto en el navegador normal');
    const extA = new URL(a.src).pathname.split('.').pop();
    console.log(`1. navegador con WebP -> .${extA}, ${a.w}x${a.h}`);
    if (extA !== 'webp') throw new Error(`Se esperaba .webp y salió .${extA}`);

    // 2. Navegador como Safari: antes daba "tu navegador no ha podido
    //    convertir esa imagen"; ahora cae a JPEG y la guarda.
    safari = await abrir(true);
    await registrar(safari, `jpg_${rand}`);
    const b = await subir(safari);
    if (!b) throw new Error('No se ha guardado la foto en el navegador sin WebP');
    const extB = new URL(b.src).pathname.split('.').pop();
    console.log(`2. navegador sin WebP -> .${extB}, ${b.w}x${b.h}`);
    if (extB !== 'jpg') throw new Error(`Se esperaba .jpg y salió .${extB}`);
    if (b.w !== 256 || b.h !== 256) throw new Error(`No se ha recortado: ${b.w}x${b.h}`);
    await safari.screenshot({ path: `${DIR}/s37-foto-jpeg.png`, fullPage: true });

    // 3. Y se puede quitar igual.
    await safari.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await safari.waitForSelector('button:has-text("Quitar foto")', { timeout: 20000 });
    await safari.locator('button:has-text("Quitar foto")').locator('visible=true').first().click();
    await safari.waitForTimeout(2500);
    await safari.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await safari.waitForTimeout(2000);
    const quedan = await safari.evaluate(() =>
      [...document.querySelectorAll('img')].filter((i) => i.src.includes('/avatars/')).length
    );
    console.log(`3. se puede quitar: ${quedan === 0}`);
    if (quedan !== 0) throw new Error('La foto JPEG sigue ahí tras quitarla');

    console.log('\nOK: la foto se guarda en WebP donde se puede y en JPEG donde no (iPhone).');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (safari) await safari.screenshot({ path: `${DIR}/ERROR37.png`, fullPage: true });
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
