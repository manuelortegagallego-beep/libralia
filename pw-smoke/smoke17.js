require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { pulsarEnLibro, cerrarModal } = require('./accion-de-libro');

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
    // LA TARJETA ES EL DISPARADOR DE UN MODAL desde el 28-12-2026 (§12).
    // Este script probaba el formulario que se desplegaba dentro de la lista
    // (19-12-2026), que se DEROGO ese dia: /buscar paso a rejilla con modal,
    // igual que el resto de la app, porque era la unica lista con su propia
    // manera de anadir un libro. Se reescribe, no se silencia.
    const tarjetas = page.locator('li[id^="r-"]');
    await tarjetas.first().waitFor({ timeout: 30000 });
    const cuerpo2 = await page.innerText('body');
    if (/En Libbook|catálogo de Google Books/.test(cuerpo2)) {
      throw new Error('La busqueda sigue separando los resultados por su fuente');
    }
    const nResultados = await tarjetas.count();
    if (nResultados === 0) throw new Error('No hubo ningun resultado para "Patria Aramburu"');
    await shot('s17-02-lista-unica');

    // 3. Pulsar la tarjeta abre el modal, con los cuatro destinos de un
    //    toque, el boton de compra y la salida a la ficha completa.
    const candidata = page.locator('li[id^="r-"]:has(img)').first();
    if ((await candidata.count()) === 0) {
      throw new Error('Ningun resultado de la busqueda trae portada');
    }
    const urlAntes = page.url();
    await candidata.locator('button').first().click();
    const modal = page.locator('dialog[open]');
    await modal.waitFor({ state: 'visible', timeout: 20000 });
    if (page.url() !== urlAntes) {
      throw new Error(`Abrir el modal ha navegado a otra pagina: ${page.url()}`);
    }
    const dentro = await modal.innerText();
    for (const opcion of ['Lo he leído', 'Lo tengo pendiente', 'Me lo apunto', 'Ver ficha completa']) {
      if (!dentro.includes(opcion)) {
        throw new Error(`El modal del resultado no ofrece "${opcion}": ${dentro.slice(0, 200)}`);
      }
    }
    // Y el formulario de seis campos NO se ha perdido: baja a este enlace.
    if (!dentro.includes('Añadir valoración y reseña')) {
      throw new Error('El modal no ofrece el formulario de valoración');
    }
    await shot('s17-03-modal-resultado');
    await cerrarModal(page);

    // 4. Guardar desde la busqueda deja el libro en la biblioteca y vuelve
    //    a /buscar, al ancla de su fila.
    await anadirDesdeBuscar(page, BASE, 'Patria Aramburu', 'leido');
    // QUE libro se ha anadido lo dice el propio helper. Escribir "Patria" a
    // mano no vale: el buscador devuelve varias obras con ese titulo y la
    // primera no tiene por que ser la que se guardo (§5.2, el desempate).
    const anadido = anadirDesdeBuscar.titulo;
    if (!/\/buscar\?/.test(page.url()) && !/\/libros\//.test(page.url())) {
      throw new Error(`Al guardar no se ha vuelto a /buscar: ${page.url()}`);
    }
    await shot('s17-04-guardado-vuelve-a-buscar');

    // 5. Buscar lo mismo otra vez: se avisa de que ya lo tienes ANTES de
    //    entrar en la ficha, y ese resultado ya no ofrece anadirlo.
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria')}`, {
      waitUntil: 'domcontentloaded',
    });
    // OJO: no vale `waitForSelector('text=En tu biblioteca')`. Ese texto
    // existe ya en el DOM, OCULTO, dentro de cada modal cerrado ("Ya está en
    // tu biblioteca"), asi que la espera resuelve sobre un nodo invisible y
    // no distingue nada. Se abre el modal del libro y se mira dentro.
    await page.locator('li[id^="r-"]').first().waitFor({ timeout: 30000 });
    const fila = page.locator(`li[id^="r-"]:has-text("${anadido.slice(0, 30)}")`).first();
    await fila.locator('button').first().click();
    await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 20000 });
    const suyo = await page.locator('dialog[open]').innerText();
    if (!suyo.includes('Ya está en tu biblioteca')) {
      throw new Error(`Un libro que ya es tuyo sigue ofreciendo anadirlo: ${suyo.slice(0, 200)}`);
    }
    await cerrarModal(page);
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
    // El `estado=` viaja hasta el formulario de "Leido" y lo deja marcado
    // (§12): eso no se perdio al pasar al modal.
    await pulsarEnLibro(page, page.locator('li[id^="r-"]').first(), 'Añadir valoración y reseña');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido/, { timeout: 25000 });
    const marcado = page.locator('input[type="radio"][name="estado"][value="lo_quiero"]');
    if (!(await marcado.isChecked())) {
      throw new Error('El destino de la busqueda no deja marcado "Lo quiero"');
    }
    await shot('s17-06-destino-lo-quiero');
    // El boton cambia de nombre segun el destino: "Guardar lectura" cuando
    // se guarda como leido y "Guardar en mi biblioteca" cuando no, que es
    // este caso (`estado=lo_quiero`).
    await page
      .locator('button:has-text("Guardar en mi biblioteca"), button:has-text("Guardar lectura")')
      .first()
      .click();
    await page.waitForURL((u) => !/\/leido/.test(u.toString()), { timeout: 25000 });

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
