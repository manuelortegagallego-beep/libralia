require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `isbn_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

const ISBN_REAL = '9780141439518'; // Pride and Prejudice (Penguin Classics), en Open Library
const ISBN_NO_ASIGNADO = '9999999999994'; // checksum válido, no existe en ningún catálogo

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    await page.screenshot({
      path: `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`,
    });
  }

  try {
    // 1. Registro
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
    console.log('OK: registro');

    // 2. ISBN real -> debe encontrarlo en catálogo externo (o, si una
    // ejecución anterior de este test ya lo guardó, detectarlo como
    // existente) y en cualquier caso acabar en su ficha.
    await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    await page.fill('#isbn', ISBN_REAL);
    await page.click('button:has-text("Buscar")');
    await Promise.race([
      page.waitForSelector('#title', { timeout: 15000 }),
      page.waitForSelector('text=ya está en nuestro catálogo', { timeout: 15000 }),
    ]);

    let fichaUrl;
    if (await page.locator('#title').count()) {
      const tituloValor = await page.inputValue('#title');
      if (!tituloValor.toLowerCase().includes('pride')) {
        throw new Error(`Título inesperado tras buscar en catálogo: "${tituloValor}"`);
      }
      console.log('OK: encontrado en catálogo externo, título =', tituloValor);
      await Promise.all([
        page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 }),
        page.click('button:has-text("Guardar")'),
      ]);
      fichaUrl = page.url();
      await page.waitForSelector('text=Lo quiero', { timeout: 10000 });
      console.log('OK: libro creado desde catálogo, ficha =', fichaUrl);
    } else {
      console.log('OK: ISBN ya existía de una ejecución anterior, se detecta como existente');
      await Promise.all([
        page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 }),
        page.click('a:has-text("Ver la ficha")'),
      ]);
      fichaUrl = page.url();
    }

    // 3. Repetir la búsqueda del mismo ISBN -> ahora debe ser "ya existe" y
    // enlazar a la misma ficha, sin volver a llamar al catálogo externo.
    await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    await page.fill('#isbn', ISBN_REAL);
    await page.click('button:has-text("Buscar")');
    await page.waitForSelector('text=ya está en nuestro catálogo', { timeout: 15000 });
    const hrefExistente = await page.getAttribute('a:has-text("Ver la ficha")', 'href');
    if (!fichaUrl.endsWith(hrefExistente)) {
      throw new Error(
        `El ISBN repetido no enlaza a la misma ficha: esperado ${fichaUrl}, obtenido ${hrefExistente}`
      );
    }
    console.log('OK: ISBN duplicado detecta la ficha existente');

    // 4. ISBN sin asignar -> no está en ningún catálogo, ofrece alta manual
    // con el ISBN ya prerellenado.
    await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    await page.fill('#isbn', ISBN_NO_ASIGNADO);
    await page.click('button:has-text("Buscar")');
    await page.waitForSelector('text=No hemos encontrado', { timeout: 15000 });
    await Promise.all([
      page.waitForURL(/\/libros\/nuevo\?isbn=/, { timeout: 10000 }),
      page.click('a:has-text("Añadirlo a mano")'),
    ]);
    const isbnPrerellenado = await page.inputValue('#isbn');
    if (isbnPrerellenado !== ISBN_NO_ASIGNADO) {
      throw new Error(
        `El ISBN no se prerrellenó en el alta manual: esperado ${ISBN_NO_ASIGNADO}, obtenido ${isbnPrerellenado}`
      );
    }
    console.log('OK: ISBN no encontrado cae al alta manual con el ISBN prerrellenado');

    // Completamos el alta manual para confirmar que el ISBN se guarda.
    await page.fill('#original_title', `Libro de prueba ${rand}`);
    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 }),
      page.click('button:has-text("Guardar")'),
    ]);
    await page.waitForSelector('text=Lo quiero', { timeout: 10000 });
    console.log('OK: alta manual con ISBN completada');

    if (errors.length > 0) {
      console.log('Errores de consola/página detectados:', errors);
      process.exitCode = 1;
    } else {
      console.log('TODO OK');
    }
  } catch (err) {
    console.error('FALLO:', err.message);
    await shot('smoke15-fallo');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
