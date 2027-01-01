// smoke54: respuestas a los comentarios de Actividad (20-12-2026, §4.16).
//
// Lo que vigila:
//   1. Carol, que NO es contacto de Alice, puede responder a su comentario en
//      el evento de Bob. Es la regla de siempre —si ves el evento, escribes—,
//      y lo que se comprueba es que las respuestas no la han estrechado.
//   2. La respuesta se lee anidada bajo su comentario.
//   3. Responder a una respuesta NO crea un tercer nivel: la caja que se abre
//      es la del comentario original y el texto nace citando con "@".
//   4. Borrar el comentario padre se lleva sus respuestas.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const BOB = `hil_b${rand}`, ALICE = `hil_a${rand}`, CAROL = `hil_c${rand}`;
const password = 'ClaveSegura123';
const LIBRO = `Hilo de comentarios ${rand}`;
const COMENTARIO = `Yo lo lei el ano pasado ${rand}`;
const RESPUESTA = `A mi me encanto ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  const shot = (n) => page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });

  async function registrar(u) {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${u}`);
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'domcontentloaded' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login');
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(BASE + '/'), page.click('button[type="submit"]')]);
  }
  // El evento de Bob en el feed de quien tenga la sesion abierta.
  function tarjeta() {
    return page.locator(`li:has-text("${LIBRO}")`).first();
  }

  try {
    // Bob publica un libro. Alice y Carol son contactos SUYOS, pero no entre
    // ellas: esa es la situacion que importa.
    await registrar(BOB);
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'domcontentloaded' });
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.');

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'domcontentloaded' });
    await page.fill('#original_title', LIBRO);
    await page.fill('#autor', 'Autora de prueba');
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
    await logout();

    // Alice y Carol SIGUEN a Bob. Un paso cada una y sin que Bob haga nada:
    // su perfil nace publico, asi que el seguimiento se acepta al insertarlo
    // (CLAUDE.md §4.24). Antes hacian falta dos solicitudes y que Bob entrara
    // a aceptarlas una por una.
    await registrar(ALICE);
    await seguirA(page, BASE, BOB);
    await logout();
    await registrar(CAROL);
    await seguirA(page, BASE, BOB);
    await logout();

    // Alice comenta el evento de Bob.
    await login(ALICE);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await tarjeta().waitFor({ timeout: 20000 });
    // NOMBRE EXACTO, no `has-text`. `has-text` casa por SUBSTRING y sin
    // distinguir mayusculas, asi que "Comentar" casaba tambien el disparador
    // del modal —la tarjeta entera es un <button> desde el 28-12-2026— porque
    // el libro de esta prueba se llama "Hilo de comentarios ...": "comentar"
    // esta dentro de "comentarios". El `.first()` cogia el disparador, se
    // abria el modal del libro y el textarea no aparecia nunca.
    await tarjeta().getByRole('button', { name: 'Comentar', exact: true }).click();
    await tarjeta().locator('textarea').first().fill(COMENTARIO);
    await tarjeta().locator('button:has-text("Publicar")').click();
    await page.waitForSelector(`text=${COMENTARIO}`, { timeout: 20000 });
    await shot('s54-01-comentario');
    console.log('0. OK: Alice comenta el evento de Bob');
    await logout();

    // 1 y 2. Carol, que NO es contacto de Alice, responde, y la respuesta se
    //        lee anidada bajo el comentario de Alice.
    await login(CAROL);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await tarjeta().waitFor({ timeout: 20000 });
    let body = await page.innerText('body');
    if (!body.includes(COMENTARIO)) {
      throw new Error('1. Carol no ve el comentario de Alice (y deberia, §4.16)');
    }

    await tarjeta().locator('button:has-text("Responder")').first().click();
    const caja = tarjeta().locator('textarea[id^="respuesta-"]');
    await caja.waitFor({ timeout: 10000 });
    // Responder al comentario original no precarga ninguna mencion.
    if ((await caja.inputValue()).trim() !== '') {
      throw new Error('1. La caja de responder al original no deberia venir rellena');
    }
    await caja.fill(RESPUESTA);
    await tarjeta().locator('button:has-text("Publicar")').click();
    await page.waitForSelector(`text=${RESPUESTA}`, { timeout: 20000 });
    await shot('s54-02-respuesta');
    console.log('1. OK: Carol responde a Alice sin ser contacto suyo');

    // La respuesta esta DENTRO del bloque sangrado del comentario de Alice.
    const sangrado = tarjeta().locator('div.border-l').filter({ hasText: RESPUESTA });
    if (!(await sangrado.count())) {
      throw new Error('2. La respuesta no se pinta anidada bajo su comentario');
    }
    console.log('2. OK: la respuesta se lee anidada');

    // 3. Responder a una RESPUESTA abre la caja del comentario original y el
    //    texto nace con la mencion: asi nunca se llega a un tercer nivel.
    //    (Que la base tambien lo rechaza lo prueba el caso 108 de pgTAP.)
    const responderes = tarjeta().locator('button:has-text("Responder")');
    const cuantos = await responderes.count();
    if (cuantos < 2) throw new Error('3. La respuesta no ofrece "Responder"');
    await responderes.nth(cuantos - 1).click();
    const caja2 = tarjeta().locator('textarea[id^="respuesta-"]');
    await caja2.waitFor({ timeout: 10000 });
    const precargado = await caja2.inputValue();
    if (!precargado.startsWith('@')) {
      throw new Error(`3. Responder a una respuesta no cita al autor: "${precargado}"`);
    }
    await shot('s54-03-mencion');
    console.log(`3. OK: responder a una respuesta cita ("${precargado.trim()}") y no anida mas`);
    await logout();

    // 4. Bob, dueno del evento, borra el comentario de Alice: se va con su
    //    respuesta (on delete cascade). Una respuesta sin pregunta no se lee.
    await login(BOB);
    // En su propio feed no esta lo suyo (el feed solo ensena lo de los
    // demas): se borra desde la ficha del libro, en "Comentarios de tus
    // contactos". El libro entro como pendiente, asi que esta en esa pestana
    // y no en "Mis lecturas", que es la que sale por defecto.
    await page.goto(`${BASE}/biblioteca?estado=pendientes`, { waitUntil: 'networkidle' });
    // Biblioteca pasa a rejilla con modal el 28-12-2026 (§12): la tarjeta ya
    // no es un enlace con el titulo, es un <button> que abre el modal, y la
    // ficha se alcanza desde dentro. Esta linea buscaba el enlace viejo.
    await page.click(`button:has-text("${LIBRO}")`);
    await page.click('a:has-text("Ver ficha completa")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
    await page.waitForSelector(`text=${COMENTARIO}`, { timeout: 20000 });
    // La fila de UN comentario, no el <li> que lo envuelve con sus
    // respuestas: el marco de cada comentario es `div.flex.items-start` y
    // lleva su propia "x" (ver Fila en comentarios.tsx).
    await page
      .locator('div.items-start:has(button[aria-label="Borrar comentario"])')
      .filter({ hasText: COMENTARIO })
      .first()
      .locator('button[aria-label="Borrar comentario"]')
      .click();
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (body.includes(COMENTARIO)) throw new Error('4. El comentario no se ha borrado');
    if (body.includes(RESPUESTA)) {
      throw new Error('4. La respuesta ha sobrevivido al borrado de su comentario');
    }
    await shot('s54-04-borrado-en-cascada');
    console.log('4. OK: borrar el comentario se lleva su respuesta');

    if (errors.length) throw new Error('Errores de pagina: ' + errors.join(' | '));
    console.log('\nsmoke54 VERDE');
  } catch (e) {
    console.error('smoke54 ROJO:', e.message);
    await shot('s54-ERROR');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
