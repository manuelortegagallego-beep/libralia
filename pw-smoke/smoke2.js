require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro de prueba ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    // 0. Crear cuenta
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    // 1. Ir a "Añadir un libro"
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.fill('#autor', 'Autora de Prueba');
    await page.fill('#first_year', '2020');
    await page.check('input[name="estado"][value="pendiente"]');
    await shot('05-nuevo-libro-form');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });
    await page.waitForSelector(`text=${titulo}`, { timeout: 10000 });
    await page.waitForSelector('text=Tu estado:', { timeout: 10000 });
    const estadoTrasCrear = await page.innerText('body');
    if (!estadoTrasCrear.includes('Pendiente')) {
      throw new Error('El libro no quedó como "Pendiente" tras crearlo');
    }
    await shot('06-ficha-libro-pendiente');

    // 2. Marcarlo como leído desde la ficha (enlace al formulario de valoración)
    const urlFicha = page.url();
    await page.click('a:has-text("Leído")');
    await page.waitForURL(`${urlFicha}/leido`, { timeout: 10000 });
    await page.waitForSelector('button:has-text("Guardar lectura")', { timeout: 10000 });
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(urlFicha, { timeout: 10000 });
    await page.waitForSelector('text=Tu estado:', { timeout: 10000 });
    const estadoTrasLeido = await page.innerText('body');
    if (!estadoTrasLeido.includes('Leído')) {
      throw new Error('El libro no quedó como "Leído" tras guardar la lectura')
    }
    await shot('07-ficha-libro-leido');

    // 3. Comprobar que aparece en "Mi biblioteca" con ese estado
    // EL ESTADO YA NO SE LEE EN LA FILA. Biblioteca paso a rejilla de tres el
    // 28-12-2026 (§12) y en 104 px no cabe el chip, asi que buscar la palabra
    // "Leido" en la pagina no prueba nada. Lo que SI prueba el estado es en
    // que pestana cae el libro: en "Mis lecturas" si, y en "Los quiero" no.
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=${titulo}`, { timeout: 10000 });
    const bodyBiblioteca = await page.innerText('body');
    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    const enLosQuiero = (await page.innerText('body')).includes(titulo);
    if (!bodyBiblioteca.includes(titulo) || enLosQuiero) {
      throw new Error('El libro no aparece en Mi biblioteca con el estado correcto');
    }
    await shot('08-mi-biblioteca');

    console.log('OK: alta manual de libro + cambio de estado + biblioteca funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR2-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
