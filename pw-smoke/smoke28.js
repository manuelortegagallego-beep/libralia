// Respaldo del escáner: leer el ISBN de una foto del código de barras, sin
// pasar por getUserMedia. Es la vía que queda cuando la cámara en vivo no
// enfoca en un móvil real.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const FOTO = `${DIR}/ean13.png`;
const ISBN = '9788490663950';
const rand = Math.random().toString(36).slice(2, 7);
const user = `fot_${rand}`;
const shots = [];
const errores = [];

(async () => {
  if (!fs.existsSync(FOTO)) {
    // El generador vive en el REPO, no en el scratchpad: alli se perdia con
    // cada limpieza y la prueba moria con "Cannot find module".
    execFileSync(process.execPath, [require.resolve('./hacer-ean13-png'), FOTO], {
      stdio: 'inherit',
    });
  }

  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 200)));
  p.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
  const shot = async (n) => {
    const r = `${DIR}/${n}.png`;
    await p.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };

  try {
    await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
    console.log('1. cuenta creada');

    // 2. Solo queda la foto: el escaneo en vivo se retiró el 14-12-2026
    //    porque no funcionaba en un móvil de verdad.
    await p.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    await p.waitForSelector('text=Hacer una foto del código', { timeout: 20000 });
    const enVivo = await p.locator('button:has-text("Escanear con la cámara")').count();
    console.log(`2. está la foto, y ya no el escaneo en vivo (quedan ${enVivo})`);
    if (enVivo > 0) throw new Error('Sigue saliendo el escaneo en vivo');
    await shot('s28-01-solo-foto');

    // 3. La foto se lee y deja el ISBN en el campo.
    await p.locator('input[type="file"]').first().setInputFiles(FOTO);
    await p.waitForFunction(
      (isbn) => {
        const campo = document.querySelector('#isbn');
        return campo instanceof HTMLInputElement && campo.value === isbn;
      },
      ISBN,
      { timeout: 40000, polling: 100 }
    );
    console.log(`3. ha leído el ISBN de la foto: ${ISBN}`);

    // 4. Y busca sola, igual que el escaneo en vivo.
    await p.waitForFunction(
      () => {
        const t = document.querySelector('main')?.innerText ?? '';
        return t.includes('catálogo') || t.includes('Revisa los datos') || t.includes('No hemos encontrado');
      },
      undefined,
      { timeout: 40000 }
    );
    const resultado = await p.locator('main').first().innerText();
    console.log('4. ha buscado sola, sin pulsar nada');
    console.log(`   resultado: ${resultado.split('\n').find((l) => l.trim()) ?? ''}`);
    await shot('s28-02-resultado');

    // 5. Una foto que no lleva código da un error claro, no un fallo mudo.
    await p.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    const sinCodigo = `${DIR}/s28-01-solo-foto.png`;
    await p.locator('input[type="file"]').first().setInputFiles(sinCodigo);
    const alerta = p.locator('p[role="alert"]', { hasText: 'No hemos podido leer' });
    await alerta.first().waitFor({ timeout: 40000 });
    const aviso = await alerta.first().innerText();
    console.log(`5. foto sin código -> avisa: "${aviso.slice(0, 60)}…"`);
    await shot('s28-03-sin-codigo');

    // 6. Tras el error se puede volver a intentar: el campo sigue ahí.
    await p.locator('input[type="file"]').first().setInputFiles(FOTO);
    await p.waitForFunction(
      (isbn) => {
        const campo = document.querySelector('#isbn');
        return campo instanceof HTMLInputElement && campo.value === isbn;
      },
      ISBN,
      { timeout: 40000, polling: 100 }
    );
    console.log('6. tras el error, un segundo intento sí lee');

    console.log('\nOK: la foto del código funciona como respaldo del escaneo en vivo.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR28-estado-final');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
