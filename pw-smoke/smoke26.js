// Foto de perfil: subirla, verla en el propio perfil, que la vea un contacto
// y no una desconocida, y poder quitarla.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const fs = require('fs');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const FOTO = `${DIR}/foto-prueba.png`;
const rand = Math.random().toString(36).slice(2, 7);
const ana = `fot_a_${rand}`;
const bob = `fot_b_${rand}`;
const shots = [];
const errores = [];

// Un PNG 240x160 (no cuadrado, para comprobar que se recorta) de color plano.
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
  ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RGB
  const filas = [];
  for (let y = 0; y < H; y++) {
    const fila = Buffer.alloc(1 + W * 3);
    for (let x = 0; x < W; x++) {
      fila[1 + x * 3] = 91;      // morado de la marca
      fila[2 + x * 3] = 63;
      fila[3 + x * 3] = 224;
    }
    filas.push(fila);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(filas))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(ruta, png);
}

(async () => {
  hacerPng(FOTO);
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
    p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
    return p;
  };
  const shot = async (page, n) => {
    const r = `${DIR}/${n}.png`;
    await page.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };
  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };
  // Cuántas imágenes del bucket de avatares se están pintando.
  const caras = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('img')].filter((i) => i.src.includes('/avatars/')).length
    );

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    // 2. Sin foto se enseña el monograma, no una imagen rota.
    await pa.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await pa.waitForSelector('text=Añadir foto', { timeout: 20000 });
    console.log(`2. sin foto no hay imagen: ${(await caras(pa)) === 0}`);
    await shot(pa, 's26-01-sin-foto');

    // 3. Subir una foto: se recorta y se guarda sola.
    await pa.setInputFiles('input[type="file"][accept="image/*"]', FOTO);
    await pa.waitForSelector('text=Foto guardada', { timeout: 30000 });
    console.log('3. la foto se ha guardado');
    await shot(pa, 's26-02-foto-subida');

    // 4. Y se ve en el perfil al recargar: viene del bucket, firmada.
    await pa.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const propias = await caras(pa);
    console.log(`4. se ve en mi perfil: ${propias > 0}`);
    await shot(pa, 's26-03-perfil-con-foto');
    if (propias === 0) throw new Error('La foto no se ve en el propio perfil');

    // 5. Es un WebP de 256x256: se ha recortado y comprimido en el navegador.
    const medidas = await pa.evaluate(() => {
      const img = [...document.querySelectorAll('img')].find((i) => i.src.includes('/avatars/'));
      return img ? { w: img.naturalWidth, h: img.naturalHeight, src: img.src } : null;
    });
    console.log(`5. recortada a cuadrado: ${medidas.w}x${medidas.h}`);
    if (medidas.w !== 256 || medidas.h !== 256) {
      throw new Error(`No se ha recortado a 256x256: ${medidas.w}x${medidas.h}`);
    }

    // 6. Una desconocida SI la ve, desde el 31-12-2026 (CLAUDE.md §4.23):
    //    `private.can_view_avatar` firma ademas la foto de quien esta en el
    //    directorio, porque una lista de resultados en monogramas no sirve
    //    para reconocer a nadie. El caso 54 de la suite pgTAP se reescribio
    //    ese mismo dia por esto; esta prueba se quedo atras y afirmaba la
    //    regla derogada. Ninguna de las cuatro politicas de `storage.objects`
    //    cambio: lo que cambio es la funcion que usan.
    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    console.log(`6. una desconocida ve la foto: ${(await caras(pb)) > 0}`);
    await shot(pb, 's26-04-desconocida');
    if ((await caras(pb)) === 0) throw new Error('Una desconocida NO ve la foto (§4.23)');

    // 7. Un contacto sí.
    await pb.goto(`${BASE}/i/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    await pa.goto(`${BASE}/perfil/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await pa.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pa.waitForTimeout(2500);
    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const vistas = await caras(pb);
    console.log(`7. un contacto sí la ve: ${vistas > 0}`);
    await shot(pb, 's26-05-contacto-ve-foto');
    if (vistas === 0) throw new Error('Un contacto no ve la foto');

    // 8. Quitarla la borra de todas partes.
    await pa.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await pa.waitForSelector('button:has-text("Quitar foto")', { timeout: 20000 });
    await pa.locator('button:has-text("Quitar foto")').locator('visible=true').first().click();
    await pa.waitForTimeout(2500);
    await pa.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    console.log(`8. se puede quitar: ${(await caras(pa)) === 0}`);
    if ((await caras(pa)) !== 0) throw new Error('La foto sigue ahí tras quitarla');

    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    console.log(`9. y deja de verla el contacto: ${(await caras(pb)) === 0}`);
    if ((await caras(pb)) !== 0) throw new Error('El contacto sigue viendo la foto borrada');

    console.log('\nOK: foto de perfil, recorte, quién la ve y quitarla.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR26-ana');
    if (pb) await shot(pb, 'ERROR26-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
