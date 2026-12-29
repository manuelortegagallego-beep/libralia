require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro leido ${rand}`;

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

    // 1. Crear libro marcando directamente "ya lo he leído"
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.fill('#autor', 'Autora de Prueba');
    await page.fill('#first_year', '2021');
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');

    // Debe redirigir al formulario de valoración
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });
    await page.waitForSelector(`text=${titulo}`, { timeout: 10000 });
    await shot('10-form-leido-inicial');

    const urlLeido = page.url();
    const urlFicha = urlLeido.replace(/\/leido$/, '');

    // 2. Rellenar valoración, reseña, spoilers y visibilidad
    await page.click('label:has-text("4,5 de 5 estrellas")');
    await page.fill('#review', 'Una primera lectura muy buena, con giros inesperados.');
    await page.check('input[name="contains_spoilers"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(urlFicha, { timeout: 10000 });
    await page.waitForSelector('textarea[name="review"]', { timeout: 10000 });

    const bodyTrasPrimeraLectura = await page.innerText('body');
    if (!bodyTrasPrimeraLectura.includes('4,5 / 5')) {
      throw new Error('No se ve la valoración de 4,5 estrellas tras guardar la lectura');
    }
    if (!bodyTrasPrimeraLectura.includes('Volver a leer')) {
      throw new Error('El enlace debería decir "Volver a leer" tras marcarlo como leído');
    }
    // La ficha enseña ahora la última lectura en campos editables: la reseña
    // y el aviso de spoilers viajan en el formulario, no como texto plegado.
    if ((await page.inputValue('#review')) !== 'Una primera lectura muy buena, con giros inesperados.') {
      throw new Error('La reseña no se ha guardado en la última lectura');
    }
    if (!(await page.isChecked('input[name="contains_spoilers"]'))) {
      throw new Error('No se ha guardado la marca de spoilers');
    }
    await shot('11-ficha-tras-primera-lectura');

    // 3. Comprobar que aparece en "Mi biblioteca" como Leído
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=${titulo}`, { timeout: 10000 });
    // REESCRITO EL 29-12-2026, no silenciado: esto exigia la palabra "Leído"
    // en la pagina, y ese chip SE QUITO el 28-12-2026 al pasar Biblioteca a
    // rejilla de tres, porque en 104 px no cabe (CLAUDE.md §12). La prueba
    // afirmaba una regla derogada. Lo que de verdad hay que comprobar es que
    // el libro esta en la pestaña de lecturas, que es donde van los leidos.
    const bodyBiblioteca = await page.innerText('body');
    if (!bodyBiblioteca.includes(titulo)) {
      throw new Error('El libro no aparece en Mi biblioteca');
    }
    await page.goto(`${BASE}/biblioteca?estado=lecturas`, { waitUntil: 'networkidle' });
    if (!(await page.innerText('body')).includes(titulo)) {
      throw new Error('El libro no aparece en la pestaña Mis lecturas');
    }
    await shot('12-biblioteca-tras-primera-lectura');

    // 4. Relectura: marcar "Leyendo" y luego "Volver a leer" con otra valoración
    await page.goto(urlFicha, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Leyendo")');
    await page.waitForSelector('button[aria-pressed="true"]:has-text("Leyendo")', {
      timeout: 10000,
    });
    await shot('13-ficha-releyendo');

    await page.click(`a[href="/libros/${urlFicha.split('/').pop()}/leido"]`);
    await page.waitForURL(urlLeido, { timeout: 10000 });
    await page.click('label:has-text("3,0 de 5 estrellas")');
    await page.fill('#review', 'En la relectura me ha gustado menos.');
    await page.click('button[type="submit"]');
    await page.waitForURL(urlFicha, { timeout: 10000 });
    await page.waitForSelector('textarea[name="review"]', { timeout: 10000 });

    const bodyTrasRelectura = await page.innerText('body');
    // La relectura es la lectura más reciente: va en el formulario. La
    // primera queda listada abajo, en "Lecturas anteriores", con su spoiler
    // plegado.
    if ((await page.inputValue('#review')) !== 'En la relectura me ha gustado menos.') {
      throw new Error('No se ve la reseña de la relectura');
    }
    if (!bodyTrasRelectura.includes('Lecturas anteriores')) {
      throw new Error('No aparece la lista de lecturas anteriores');
    }
    if (!bodyTrasRelectura.includes('Contiene spoilers')) {
      throw new Error('La entrada de la primera lectura (con spoilers) ha desaparecido');
    }
    if (!bodyTrasRelectura.includes('3,0 / 5') || !bodyTrasRelectura.includes('4,5 de 5')) {
      throw new Error('No se ven ambas valoraciones (4,5 y 3 estrellas) tras la relectura');
    }
    await shot('14-ficha-tras-relectura');

    console.log('OK: alta leído + valoración/reseña + relectura funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR3-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
