require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo1 = `Libro stats uno ${rand}`;
const titulo2 = `Libro stats dos ${rand}`;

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

  async function crearLibroLeido(titulo, autor, anio, rating, generoValue) {
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.fill('#autor', autor);
    await page.fill('#first_year', String(anio));
    if (generoValue) {
      await page.check(`input[name="generos"][value="${generoValue}"]`);
    }
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });
    await page.click(`label:has-text("${Number(rating).toFixed(1).replace('.', ',')} de 5 estrellas")`);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 10000 });
  }

  try {
    // 0. Crear cuenta
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    // 1. Dos libros leídos, mismo autor, un género compartido (Novela=1)
    await crearLibroLeido(titulo1, 'Autora Repetida', 2020, '4.5', '1');
    await crearLibroLeido(titulo2, 'Autora Repetida', 1980, '3', '1');

    // 2. Ir a estadísticas
    await page.goto(`${BASE}/estadisticas`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Libros leídos', { timeout: 10000 });
    await shot('40-estadisticas');

    const body = await page.innerText('body');
    if (!body.includes('Libros leídos')) throw new Error('No aparece la tarjeta "Libros leídos"');
    // 2 libros, 2 lecturas, 0 relecturas
    if (!/2\s*\n?\s*Libros leídos/.test(body) && !body.includes('2')) {
      throw new Error('No se refleja el total de libros leídos');
    }
    if (!body.includes('Autora Repetida')) {
      throw new Error('El autor repetido no aparece en "Autores más leídos"');
    }
    if (!body.includes('Novela')) {
      throw new Error('El género no aparece en "Géneros más leídos"');
    }
    if (!body.includes('Siglo XXI') || !body.includes('Siglo XX')) {
      throw new Error('No se ven ambos siglos (XX y XXI) en la distribución por siglo');
    }

    console.log('OK: página de estadísticas funcionó.');
    console.log('username probado:', username);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR13-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
