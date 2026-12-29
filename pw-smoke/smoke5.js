require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro con generos ${rand}`;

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

    // 1. Crear un libro marcando dos géneros en el alta
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="lo_quiero"]');
    await page.check('input[name="generos"][value="1"]'); // Novela
    await page.check('input[name="generos"][value="9"]'); // Fantasía
    await shot('18-alta-con-generos');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });
    await page.waitForSelector(`text=${titulo}`, { timeout: 10000 });
    await page.waitForSelector('text=Tu estado:', { timeout: 20000 });

    const bodyFicha = await page.innerText('body');
    if (!bodyFicha.includes('Novela') || !bodyFicha.includes('Fantasía')) {
      throw new Error('Los géneros elegidos en el alta no aparecen en la ficha');
    }
    await shot('19-ficha-con-generos');

    // 2. Añadir un género más desde la propia ficha
    await page.waitForSelector('text=Añadir categorías', { timeout: 20000 });
    // El visor de Next.js mantiene en el DOM, ocultas, copias de páginas
    // anteriores (caché de segmentos de ruta). Hay que acotar todo a la
    // única copia visible del formulario "Añadir categorías" para no leer
    // contenido obsoleto de esa caché.
    const formularioGeneros = page
      .locator('form', { has: page.locator('h2:has-text("Añadir categorías")') })
      .locator('visible=true');
    await formularioGeneros.locator('input[name="generos"][value="18"]').check();
    await page.click('button:has-text("Guardar categorías")');
    // La casilla de "Clásicos" en pendientes solo desaparece cuando la
    // página realmente ha vuelto a cargar tras guardar (antes del clic ya
    // existía el texto "Tu estado:" y la propia etiqueta "Clásicos" como
    // casilla, así que esperar por ellos no distingue la página vieja de
    // la nueva).
    await page
      .locator('form', { has: page.locator('h2:has-text("Añadir categorías")') })
      .locator('visible=true')
      .locator('input[name="generos"][value="18"]')
      .waitFor({ state: 'detached', timeout: 20000 });
    const bodyTrasAnadir = await page.innerText('body');
    if (!bodyTrasAnadir.includes('Clásicos')) {
      throw new Error('El género añadido desde la ficha no aparece');
    }
    // El formulario de "añadir géneros" ya no debe ofrecer los tres que
    // ahora están asignados (Novela, Fantasía, Clásicos).
    const generosRestantes = await page
      .locator('form', { has: page.locator('h2:has-text("Añadir categorías")') })
      .locator('visible=true')
      .locator('input[name="generos"]')
      .count();
    if (generosRestantes !== 15) {
      throw new Error(
        `Esperaba 15 géneros pendientes tras asignar 3 de 18, encontré ${generosRestantes}`
      );
    }
    await shot('20-ficha-tras-anadir-genero');

    console.log('OK: categorías en el alta manual + categorías añadidas desde la ficha funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR5-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
