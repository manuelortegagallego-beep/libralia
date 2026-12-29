require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `busca_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 15000 });

    // 1. Buscar vacio: mensaje de ayuda, sin resultados
    await page.goto(`${BASE}/buscar`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Buscamos en Libbook', { timeout: 20000 });
    await shot('s17-01-buscar-vacio');

    // 2. Una SOLA lista de resultados (19-12-2026): de donde salga cada
    //    libro no es asunto de quien busca, asi que ya no hay titulares
    //    "En Libbook" / "En el catalogo de Google Books".
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('button:has-text("Añadir")', { timeout: 30000 });
    const cuerpo2 = await page.innerText('body');
    if (/En Libbook|catálogo de Google Books/.test(cuerpo2)) {
      throw new Error('La busqueda sigue separando los resultados por su fuente');
    }
    const nResultados = await page.locator('button:has-text("Añadir")').count();
    if (nResultados === 0) throw new Error('No hubo ningun resultado para "Patria Aramburu"');
    await shot('s17-02-lista-unica');

    // 3. "Anadir" despliega el formulario COMPLETO ahi mismo, sin cargar
    //    otra pagina: antes eran dos pantallas (ficha y luego /leido).
    //    Se escoge un resultado con portada: Google no la da para todos los
    //    volumenes, y eso es dato, no fallo.
    const candidata = page.locator('li:has(button:has-text("Añadir")):has(img)').first();
    if ((await candidata.count()) === 0) {
      throw new Error('Ningun resultado de la busqueda trae portada');
    }
    // El boton pasa a decir "Cerrar" al desplegarse, asi que la fila hay que
    // fijarla por su id antes de pulsar.
    const idFila = await candidata.getAttribute('id');
    const conPortada = page.locator(`li[id="${idFila}"]`);
    const urlAntes = page.url();
    await conPortada.locator('button:has-text("Añadir")').click();
    await page.waitForSelector('input[name="rating_estrellas"]', { timeout: 15000 });
    if (page.url() !== urlAntes) {
      throw new Error(`Anadir ha navegado a otra pagina: ${page.url()}`);
    }
    const inline = await conPortada.innerText();
    for (const campo of ['Reseña', 'Nota personal', 'Quién ve esta lectura']) {
      if (!inline.includes(campo)) {
        throw new Error(`El formulario desplegado no trae "${campo}"`);
      }
    }
    await shot('s17-03-form-desplegado');

    // 4. Al guardar se vuelve a /buscar y la fila ya dice "En tu biblioteca"
    await conPortada.locator('button:has-text("Guardar lectura")').click();
    // Cuando el libro ya es tuyo, su fila deja de ofrecer el boton. No vale
    // esperar el texto "En tu biblioteca": el propio formulario lleva un
    // <legend> que dice lo mismo, asi que se cumpliria sin haber guardado.
    await conPortada
      .locator('button:has-text("Cerrar")')
      .waitFor({ state: 'detached', timeout: 30000 });
    if (!/\/buscar\?/.test(page.url())) {
      throw new Error(`Al guardar no se ha vuelto a /buscar: ${page.url()}`);
    }
    await page.waitForSelector('text=En tu biblioteca', { timeout: 20000 });
    await shot('s17-04-guardado-vuelve-a-buscar');

    // 5. Buscar lo mismo otra vez: se avisa de que ya lo tienes ANTES de
    //    entrar en la ficha, y ese resultado ya no ofrece "Anadir".
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria')}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=En tu biblioteca', { timeout: 30000 });
    const fila = page.locator('li:has-text("En tu biblioteca")').first();
    if ((await fila.locator('button:has-text("Añadir")').count()) > 0) {
      throw new Error('Un libro que ya esta en la biblioteca sigue ofreciendo "Anadir"');
    }
    await shot('s17-05-ya-en-mi-biblioteca');

    // 6. Desde una pestana de la biblioteca: el destino llega hasta el
    //    formulario y lo deja ya marcado.
    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'domcontentloaded' });
    await page.click('text="Añadir un libro"');
    await page.waitForURL(/\/buscar\?estado=lo_quiero/, { timeout: 15000 });
    await page.goto(
      `${BASE}/buscar?estado=lo_quiero&q=${encodeURIComponent('la sombra del viento')}`,
      { waitUntil: 'domcontentloaded' }
    );
    await page.waitForSelector('text="Lo que elijas se añadirá a"', { timeout: 30000 });
    const idPrimero = await page
      .locator('li:has(button:has-text("Añadir"))')
      .first()
      .getAttribute('id');
    const primero = page.locator(`li[id="${idPrimero}"]`);
    await primero.locator('button:has-text("Añadir")').click();
    await primero.locator('textarea[name="review"], p:has-text("Se guardará en tu biblioteca")').first().waitFor({ timeout: 15000 });
    // Los radios de estado van sr-only (accesibles con teclado), asi que se
    // comprueba el estado, no la visibilidad.
    const marcado = primero.locator('input[type="radio"][name="estado"][value="lo_quiero"]');
    if (!(await marcado.isChecked())) {
      throw new Error('El destino de la busqueda no deja marcado "Lo quiero"');
    }
    await shot('s17-06-destino-lo-quiero');
    await primero.locator('button:has-text("Guardar en mi biblioteca")').click();
    // Guardar como "pendiente" tambien tiene que revalidar /buscar: si no, la
    // fila seguiria ofreciendo "Anadir" sobre un libro que ya es tuyo.
    await primero
      .locator('button:has-text("Cerrar")')
      .waitFor({ state: 'detached', timeout: 30000 });
    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=sombra del viento', { timeout: 20000 });
    const quiero = await page.innerText('body');
    if (!quiero.toLowerCase().includes('sombra del viento')) {
      throw new Error('El libro no ha caido en la pestana "Lo quiero"');
    }
    await shot('s17-07-biblioteca-quiero');

    // 7. Buscar por ISBN desde la misma barra: lo que ya tenemos sale con
    //    su aviso de que esta en tu biblioteca.
    await page.goto(`${BASE}/buscar?q=9788490663271`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('li', { timeout: 30000 });
    const porIsbn = await page.innerText('body');
    if (!porIsbn.toLowerCase().includes('patria')) {
      throw new Error('La busqueda por ISBN no encontro el libro que ya teniamos');
    }
    await shot('s17-08-buscar-por-isbn');

    // 7b. "Ver mas resultados" trae de verdad mas y deja donde estabas
    //     (19-12-2026). Antes pedia 34 a Google y, tras quitar las ediciones
    //     repetidas del mismo titulo, quedaban poco mas que los 10 de la
    //     primera vuelta; y ademas te devolvia arriba del todo.
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('historia de espana')}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=Ver más resultados', { timeout: 30000 });
    const antes = await page.locator('ul > li').count();
    await page.click('text="Ver más resultados"');
    await page.waitForURL(/mas=1/, { timeout: 30000 });
    await page.waitForSelector('ul > li', { timeout: 30000 });
    await page.waitForFunction((n) => document.querySelectorAll('ul > li').length > n, antes, {
      timeout: 30000,
    });
    const despues = await page.locator('ul > li').count();
    if (despues <= antes) {
      throw new Error(`"Ver mas resultados" no trajo mas: ${antes} -> ${despues}`);
    }
    const scroll = await page.evaluate(() => window.scrollY);
    if (scroll === 0) {
      throw new Error('"Ver mas resultados" ha devuelto al principio de la pagina');
    }
    await shot('s17-08b-ver-mas-resultados');

    // 8. Texto inventado: ni aqui ni fuera, y ofrece el alta manual
    await page.goto(`${BASE}/buscar?q=zzqq${rand}xx`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Añadirlo a mano', { timeout: 30000 });
    await shot('s17-09-sin-resultados');
    await page.click('text="Añadirlo a mano"');
    await page.waitForURL(/\/libros\/nuevo\?titulo=/, { timeout: 15000 });
    const valorTitulo = await page.inputValue('#original_title');
    if (!valorTitulo.includes(rand)) {
      throw new Error(`El alta manual no viene prellenada: "${valorTitulo}"`);
    }

    console.log('OK: busqueda en una sola lista, aviso de "En tu biblioteca" y alta sin salir de /buscar.');
    console.log('username probado:', username);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR17-estado-final');
    console.log('url:', page.url());
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
