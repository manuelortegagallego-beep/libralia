// Casos límite de la foto de perfil: una foto del tamaño que sube la gente de
// verdad (12 MP), y un fichero que no es una imagen aunque lo parezca por la
// extensión. El segundo tiene que dar un error que diga qué hacer.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const GRANDE = `${DIR}/foto-grande.png`;
const FALSA = `${DIR}/no-es-imagen.jpg`;
const rand = Math.random().toString(36).slice(2, 7);
const user = `img_${rand}`;
const shots = [];
const errores = [];

(async () => {
  if (!fs.existsSync(GRANDE)) {
    // El generador vive en el REPO, no en el scratchpad (ver smoke28).
    execFileSync(process.execPath, [require.resolve('./hacer-foto-grande'), GRANDE, FALSA], {
      stdio: 'inherit',
    });
  }
  if (!fs.existsSync(FALSA)) {
    fs.writeFileSync(FALSA, 'esto no es una imagen, solo texto con extension de foto\n');
  }

  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
  p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
  const shot = async (n) => {
    const r = `${DIR}/${n}.png`;
    await p.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };

  try {
    await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
    console.log('1. cuenta creada');

    await p.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await p.waitForSelector('text=Añadir foto', { timeout: 20000 });
    const mb = (fs.statSync(GRANDE).size / 1024 / 1024).toFixed(1);
    console.log(`2. el formulario ofrece añadir foto (se probará con ${mb} MB, 12 MP)`);

    // 3. Una foto de 12 MP se prepara y se guarda.
    await p.locator('input[type="file"]').first().setInputFiles(GRANDE);
    await p.waitForSelector('[role="status"]:has-text("Foto guardada")', { timeout: 60000 });
    console.log('3. la foto de 12 MP se guarda');
    await shot('s30-01-foto-grande-guardada');

    // 4. Y queda puesta de verdad: sobrevive a la recarga.
    await p.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(2000);
    const conFoto = await p.locator('img[src]').locator('visible=true').count();
    const cambiar = await p.locator('text=Cambiar foto').count();
    console.log(`4. sigue puesta tras recargar (imágenes: ${conFoto}, dice "Cambiar foto": ${cambiar > 0})`);
    if (cambiar === 0) throw new Error('La foto no se ha guardado');

    // 5. Un fichero que no es imagen: error claro, y que diga qué hacer.
    await p.locator('input[type="file"]').first().setInputFiles(FALSA);
    const alerta = p.locator('p[role="alert"]').locator('visible=true');
    await alerta.first().waitFor({ timeout: 30000 });
    const aviso = await alerta.first().innerText();
    console.log(`5. fichero que no es imagen -> "${aviso.slice(0, 70)}…"`);
    if (!/No hemos podido abrir esa imagen/.test(aviso)) {
      throw new Error(`Mensaje inesperado: ${aviso}`);
    }
    await shot('s30-02-error-formato');

    // 6. Tras el error, la foto buena sigue puesta y se puede reintentar.
    const sigue = await p.locator('text=Cambiar foto').count();
    console.log(`6. tras el error la foto anterior sigue ahí: ${sigue > 0}`);
    if (sigue === 0) throw new Error('El error se ha llevado por delante la foto que ya había');

    await p.locator('input[type="file"]').first().setInputFiles(GRANDE);
    await p.waitForSelector('[role="status"]:has-text("Foto guardada")', { timeout: 60000 });
    console.log('7. y se puede volver a subir sin recargar');

    console.log('\nOK: la foto de perfil aguanta 12 MP y explica el fallo cuando no puede.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR30-estado-final');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
