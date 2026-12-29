// La cara debe salir en todas las pantallas con navegación, y llevar a
// Perfil desde cualquiera de ellas.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const u = `car_${rand}`;

const RUTAS = [
  '/',
  '/biblioteca',
  '/buscar',
  '/actividad',
  '/actividad?tab=avisos',
  '/contactos',
  '/contactos?tab=lecturas',
  '/contactos?tab=mensajes',
  '/contactos?tab=solicitudes',
  '/perfil',
  '/cuenta',
  '/estadisticas',
  '/libros/por-isbn',
  '/libros/nuevo',
];

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errores = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));

  try {
    await registrar(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });

    // Una ficha de libro y el perfil ajeno, que llevan marco propio o
    // ninguno: se montan sobre la marcha.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', `Cara ${rand}`);
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir.*)?$/, { timeout: 20000 });
    if (/\/compartir/.test(page.url())) {
      await page.click('button:has-text("No, gracias")');
      await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 20000 });
    }
    const ficha = new URL(page.url()).pathname;

    const faltan = [];
    for (const ruta of [...RUTAS, ficha, `/perfil/${u}`]) {
      await page.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('a[aria-label="Ir a mi perfil"]', { timeout: 15000 }).catch(() => {});
      const n = await page.locator('a[aria-label="Ir a mi perfil"]').count();
      if (n !== 1) faltan.push(`${ruta} (${n})`);
    }
    if (faltan.length) throw new Error(`Sin cara, o repetida: ${faltan.join(', ')}`);
    console.log(`1. la cara sale una vez en las ${RUTAS.length + 2} pantallas`);

    // Y lleva a Perfil desde una que no sea Inicio.
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.click('a[aria-label="Ir a mi perfil"]');
    await page.waitForURL(/\/perfil$/, { timeout: 15000 });
    console.log('2. desde Biblioteca lleva a Perfil de un toque');

    // 3. Al cambiar la foto, la cara de arriba tiene que enterarse sin
    //    recargar: el perfil lo arranca el layout raíz, y hay que comprobar
    //    que la revalidación del formulario llega hasta allí.
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Añadir foto', { timeout: 20000 });
    await page.setInputFiles('input[type="file"][accept="image/*"]', `${DIR}/foto-prueba.png`);
    await page.waitForSelector('text=Foto guardada', { timeout: 30000 });
    await page.waitForTimeout(3000);
    const caraConFoto = await page.locator('a[aria-label="Ir a mi perfil"] img').count();
    console.log(`3. la cara se entera de la foto nueva sin recargar: ${caraConFoto === 1}`);
    if (caraConFoto !== 1) {
      throw new Error('La cara de la cabecera no se actualiza al cambiar la foto');
    }

    for (const [ruta, nombre] of [['/', 'car-01-inicio'], ['/biblioteca', 'car-02-biblioteca'], ['/actividad', 'car-03-actividad']]) {
      await page.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${DIR}/${nombre}.png` });
    }

    console.log('\nOK: la cara está en todas las pantallas con navegación y lleva a Perfil.');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await page.screenshot({ path: `${DIR}/ERROR-caras.png`, fullPage: true });
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
