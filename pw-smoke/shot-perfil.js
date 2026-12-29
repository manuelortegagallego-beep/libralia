require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `rd4_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const shots = [];

  async function shot(name, full) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path, fullPage: Boolean(full) });
    shots.push(path);
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });

    // Perfil recién creado: sin bio, sin libros.
    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await shot('pe-01-perfil-vacio', true);

    // Editar: nombre y bio.
    await page.click('a:has-text("Editar")');
    await page.waitForURL(/editar=1/, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await shot('pe-02-editar', true);
    await page.fill('#display_name', 'Marta Salas');
    await page.fill('#bio', 'Leo despacio, subrayo mucho y siempre tengo un libro cerca.');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForTimeout(2500);
    const trasGuardar = await page.locator('body').innerText();
    console.log('¿"Perfil guardado"?', trasGuardar.includes('Perfil guardado'));

    // Añadir un libro para que haya estantería y géneros.
    await page.goto(
      `${BASE}/buscar?q=El+infinito+en+un+junco&estado=pendiente&externo=1`,
      { waitUntil: 'networkidle' }
    );
    await page.waitForTimeout(800);
    const anadir = page.locator('button:has-text("Añadir")').first();
    if (await anadir.count()) {
      await anadir.click();
      await page.waitForTimeout(3500);
    }

    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const cuerpo = await page.locator('body').innerText();
    console.log('¿sale el nombre?', cuerpo.includes('Marta Salas'));
    console.log('¿sale el monograma MS?', cuerpo.includes('MS'));
    console.log('¿sale la bio?', cuerpo.includes('subrayo mucho'));
    console.log('¿sale "En mi estantería"?', cuerpo.includes('En mi estantería'));
    console.log('¿sale "En biblioteca"?', cuerpo.includes('En biblioteca'));
    await shot('pe-03-perfil-con-datos', true);

    console.log('OK: perfil capturado.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR-perfil-estado-final', true);
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
