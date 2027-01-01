// La portada deja de ser Actividad en pequeño (18-12-2026).
//
// Tres cosas que cambiaron en Inicio y que conviene que no se deshagan solas:
//
//   1. "Accesos rápidos" se retiró: esos tres atajos ya están en la barra
//      inferior, que sale en todas las pantallas.
//   2. "Lo último de tu círculo" enseña LOS ÚLTIMOS LIBROS del círculo, de
//      los dos tipos de evento. El 19-12-2026 dejó de ser "solo altas": un
//      libro que un contacto añade ya leído no publica alta (§4.18) y solo
//      existe como lectura, así que la portada se saltaba justo los más
//      recientes — pasó en la beta, con seis libros seguidos invisibles.
//      Lo que distingue las dos pantallas es la TARJETA, no la fuente.
//   3. La tarjeta es la ligera: ni reacciones, ni comentarios, ni reseña.
//      Si reapareciera un botón de reaccionar, es que se ha vuelto a usar
//      <EventoActividad> aquí.
//
// Y de paso que "Me lo apunto" sigue funcionando desde esa sección.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { pulsarEnLibro } = require('./accion-de-libro');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const alice = `inia_${rand}`;
const bob = `inib_${rand}`;
const password = 'ClaveSegura123';
const pendiente = `Alta pendiente ${rand}`;
const leido = `Lectura terminada ${rand}`;
const suyo = `Libro de alice ${rand}`;

const RUIDO = /Failed to execute 'measure' on 'Performance'/;

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await c.newPage();
  const shots = [];
  const errores = [];
  page.on('console', (m) => m.type() === 'error' && !RUIDO.test(m.text()) && errores.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errores.push(String(e)));

  const shot = async (n) => {
    const r = `${DIR}/${n}.png`;
    await page.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };

  async function registrar(u) {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${u}`, { timeout: 15000 });
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 15000 });
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 25000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  try {
    await registrar(alice);
    await logout();
    await registrar(bob);

    // Bob comparte con sus contactos.
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.locator('label:has(input[name="default_visibility"][value="contacts"])').first().click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 15000 });

    // Un libro PENDIENTE: eso publica un alta.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', pendiente);
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 25000 });

    // Un libro LEÍDO: eso publica una lectura, y su alta nace redundante
    // (CLAUDE.md §4.18), así que en el feed es un evento de lectura.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', leido);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 25000 });
    await page.click('label:has-text("5,0 de 5 estrellas")');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 25000 });
    await logout();

    // Alice pide contacto, Bob acepta.
    await login(alice);
    await seguirA(page, BASE, bob);
    await logout();
    await login(bob);
    // Aqui se aceptaba la solicitud. Ya no hace falta: el perfil de la
    // otra cuenta nace publico, asi que seguirla se acepta al insertar
    // y la pestana "Solicitudes" ni se pinta (CLAUDE.md §4.24).
    await logout();
    await login(alice);

    // Alice necesita UN LIBRO SUYO, y no es decorado. Desde el 31-12-2026
    // (§4.23) Inicio distingue dos estados vacios: con la biblioteca vacia,
    // "Estas leyendo" cede su sitio a las puertas de alta ("Añade tu primer
    // libro"), porque un titular sobre un hueco no es un estado vacio. Sin
    // esto, la prueba pedia una seccion que Inicio hace bien en no pintar.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', suyo);
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 25000 });
    // El alta manual solo ofrece tres estados; "Leyendo" se pone en la ficha.
    await page.click('button:has-text("Leyendo")');
    await page.waitForTimeout(2500);

    console.log('1. alice y bob ya son contactos');

    // ---- La portada ----
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h2:has-text("Lo último de tu círculo")', { timeout: 15000 });
    await shot('51-1-inicio');
    const body = await page.innerText('body');

    if (body.includes('Accesos rápidos')) {
      throw new Error('1. "Accesos rápidos" sigue en Inicio');
    }
    if (!body.includes(pendiente)) {
      throw new Error('2. El alta del contacto no sale en "Lo último de tu círculo"');
    }
    if (!body.includes(leido)) {
      throw new Error(
        '3. El libro que el contacto añadió ya leído NO sale en Inicio: su alta nace redundante (§4.18) y la portada vuelve a mirar solo altas'
      );
    }
    if (!body.includes('Ver toda la actividad')) {
      throw new Error('4. Se ha perdido el enlace "Ver toda la actividad"');
    }
    // La tarjeta ligera no trae reacciones.
    const reaccion = await page.locator('button[title*="gusta"], button[aria-label*="gusta"]').count();
    if (reaccion > 0) {
      throw new Error('5. Hay botones de reacción en Inicio: se ha vuelto a usar la tarjeta de Actividad');
    }
    console.log('2. Inicio: sin accesos rápidos, con el alta y la lectura, y sin reacciones');

    // El orden de la portada va de lo tuyo a lo ajeno, y es el pedido
    // (18-12-2026). Se comprueba el orden, no solo la presencia: mover una
    // sección de sitio no debería pasar desapercibido.
    const titulares = await page.locator('main h2, h2').allInnerTexts();
    const orden = titulares
      .map((t) => t.trim())
      .filter((t) =>
        ['Estás leyendo', 'Últimos leídos', 'Lo último de tu círculo',
         'Recomendado para ti', 'Libros de la semana'].includes(t)
      );
    const esperado = ['Estás leyendo', 'Lo último de tu círculo'];
    for (const t of esperado) {
      if (!orden.includes(t)) throw new Error(`5b. Falta la sección "${t}" en Inicio`);
    }
    // Las que estén, en este orden relativo.
    const guion = ['Estás leyendo', 'Últimos leídos', 'Lo último de tu círculo',
                   'Recomendado para ti', 'Libros de la semana'];
    const posiciones = orden.map((t) => guion.indexOf(t));
    for (let i = 1; i < posiciones.length; i++) {
      if (posiciones[i] < posiciones[i - 1]) {
        throw new Error(`5c. Las secciones de Inicio salen desordenadas: ${orden.join(' | ')}`);
      }
    }
    console.log('3. orden de la portada:', orden.join(' > '));

    // En /actividad sí están las dos cosas: la portada recorta, no esconde.
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    const act = await page.innerText('body');
    if (!act.includes(leido)) {
      throw new Error('6. La lectura del contacto tampoco está en /actividad');
    }
    console.log('4. /actividad sigue enseñando la lectura');

    // "Me lo apunto" desde la portada.
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    // La fila del libro PENDIENTE, no la primera de la lista: ahora en la
    // portada conviven altas y lecturas y la más reciente es la otra.
    // Desde el 28-12-2026 ese boton vive DENTRO del modal del libro (§12).
    await pulsarEnLibro(page, page.locator(`li:has-text("${pendiente}")`).first(), 'Me lo apunto');
    await shot('51-2-tras-apuntarse');
    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    const bib = await page.innerText('body');
    if (!bib.includes(pendiente)) {
      throw new Error('7. "Me lo apunto" desde Inicio no metió el libro en "Los quiero"');
    }
    console.log('5. "Me lo apunto" desde Inicio funciona');

    // Y la portada completa: con un libro propio terminado aparecen tambien
    // "Ultimos leidos" y "Recomendado para ti", que es la pantalla de cinco
    // secciones que se pidio el 18-12-2026.
    // El alta desde /buscar ya no despliega un formulario en la lista: la
    // tarjeta abre el modal y "Lo he leido" guarda de un toque (§4.23). Eso
    // lo sabe `anadirDesdeBuscar`, que ademas pone la valoracion despues, en
    // la ficha, sobre la lectura recien creada.
    await anadirDesdeBuscar(page, BASE, 'Ken Follett', 'leido', {
      estrellas: '5,0 de 5 estrellas',
    });

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h2:has-text("Recomendado para ti")', { timeout: 20000 });
    await shot('51-3-portada-completa');
    const todos = (await page.locator('h2').allInnerTexts())
      .map((t) => t.trim())
      .filter((t) => guion.includes(t));
    for (const t of guion) {
      if (!todos.includes(t)) throw new Error(`9. Falta "${t}" en la portada completa`);
    }
    const p2 = todos.map((t) => guion.indexOf(t));
    for (let i = 1; i < p2.length; i++) {
      if (p2[i] < p2[i - 1]) throw new Error(`10. Portada desordenada: ${todos.join(' | ')}`);
    }
    console.log('6. portada completa, en orden:', todos.join(' > '));

    console.log('OK smoke51: la portada enseña los últimos libros añadidos, no la actividad entera.');
    console.log('alice:', alice, '| bob:', bob);
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores, null, 2));
  } catch (e) {
    console.log('FALLO:', e.message);
    await shot('ERROR51');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
