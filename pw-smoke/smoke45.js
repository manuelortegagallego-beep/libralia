// smoke45: guardar un libro te devuelve a la pantalla de la que saliste, y
// a la misma fila (17-12-2026). Antes todos los caminos acababan en la ficha
// del libro, que solo es el sitio correcto cuando vienes de ahí.
//
// Comprueba además que `?volver=` NO es un open redirect: una URL externa se
// ignora y se cae al destino de siempre.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const { seguirA } = require('./seguir-a');
const { pulsarEnLibro } = require('./accion-de-libro');
const BASE = process.env.BASE || 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `vola_${rand}`;
const aliceEmail = `${aliceUser}@gmail.com`;
const bobUser = `volb_${rand}`;
const bobEmail = `${bobUser}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro del regreso ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // El servidor de desarrollo se vuelve lento tras horas abierto y
  // `networkidle` es lo primero que lo nota: margen amplio a propósito.
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const shots = [];
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
  }

  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 10000 });
  }

  async function login(email) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 40000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  // Alta manual: no depende de ningún catálogo externo.
  async function altaManual(t) {
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', t);
    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]{36}$/, { timeout: 40000 }),
      page.click('button[type="submit"]:has-text("Guardar")'),
    ]);
    return page.url().split('/').pop();
  }

  try {
    await registrar(bobUser, bobEmail);
    const workId = await altaManual(titulo);
    // Bob lo marca como leído y lo comparte, para que salga en el feed.
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });
    await page.goto(`${BASE}/libros/${workId}/leido`, { waitUntil: 'networkidle' });
    // El boton dice "Guardar relectura" cuando el libro ya tiene una lectura
    // terminada (aviso de relectura, 18-12-2026). A esta prueba le da igual
    // cual de los dos sea: lo suyo es a donde se vuelve. El rotulo lo vigila
    // smoke49.
    await page.click('button:has-text("Guardar lectura"), button:has-text("Guardar relectura")');
    await page.waitForURL(`${BASE}/libros/${workId}`, { timeout: 30000 });

    await logout();
    await registrar(aliceUser, aliceEmail);
    // Alice sigue a Bob para ver su evento. Desde el 01-01-2027 esto es UN
    // paso y UNA sesion: el perfil de Bob nace publico, asi que el trigger
    // acepta el seguimiento al insertarlo y no hay nada que aceptar (§4.24).
    // Antes habia que cerrar sesion, entrar como Bob y pulsar "Aceptar".
    await seguirA(page, BASE, bobUser, { timeout: 30000 });

    // 1. Desde Actividad, "Lo he leído" guarda y vuelve AQUÍ, a la fila.
    //
    // DOS CAMBIOS desde que se escribió esto, y los dos se reescriben en vez
    // de silenciarse. El botón vive DENTRO DEL MODAL del libro desde el
    // 28-12-2026 (§12), y desde el 31-12-2026 guarda DE UN TOQUE en vez de
    // abrir el formulario de seis campos (§4.23) — salvo si fuera relectura,
    // que no es el caso: Alice no ha leído este libro. Lo que esta prueba
    // mide sigue siendo lo mismo: a dónde se vuelve.
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=${titulo}`, { timeout: 30000 });
    if ((await page.locator('a:has-text("También lo leí")').count()) > 0) {
      throw new Error('Sigue existiendo el botón "También lo leí"');
    }
    const tarjeta = page.locator('li', { hasText: titulo }).first();
    await shot('45-1-actividad-antes-de-guardar');
    // Se pulsa "Añadir valoración y reseña", que es el enlace del modal al
    // formulario de siempre, y NO "Lo he leído": desde el 31-12-2026 ese
    // guarda de un toque, sin pasar por pantalla, y entonces el `redirect`
    // es a la MISMA ruta en la que ya estás, así que no demuestra nada sobre
    // a dónde vuelve. El formulario sigue siendo donde se ve.
    await pulsarEnLibro(page, tarjeta, 'Añadir valoración y reseña');
    await page.waitForSelector('input[name="rating_estrellas"]', { timeout: 30000 });
    // El boton dice "Guardar relectura" cuando el libro ya tiene una lectura
    // terminada (aviso de relectura, 18-12-2026). A esta prueba le da igual
    // cual de los dos sea: lo suyo es a donde se vuelve.
    await page.click('button:has-text("Guardar lectura"), button:has-text("Guardar relectura")');
    await page.waitForURL(/\/actividad(#|$)/, { timeout: 30000 });
    if (!page.url().includes('#ev-')) {
      throw new Error(`Vuelve a Actividad pero sin el ancla de la fila: ${page.url()}`);
    }
    await shot('45-2-de-vuelta-en-actividad');

    // 2. "Cancelar" vuelve al mismo sitio, no a la ficha del libro.
    await page.goto(
      `${BASE}/libros/${workId}/leido?volver=${encodeURIComponent('/actividad')}`,
      { waitUntil: 'networkidle' }
    );
    await page.click('a:has-text("Cancelar")');
    await page.waitForURL(/\/actividad$/, { timeout: 30000 });

    // 3. OPEN REDIRECT: un destino externo se ignora y cae a la ficha.
    await page.goto(
      `${BASE}/libros/${workId}/leido?volver=${encodeURIComponent('https://example.com/x')}`,
      { waitUntil: 'networkidle' }
    );
    const hrefCancelar = await page.locator('a:has-text("Cancelar")').getAttribute('href');
    if (hrefCancelar !== `/libros/${workId}`) {
      throw new Error(`Un "volver" externo no se ha filtrado: ${hrefCancelar}`);
    }
    // Y tampoco al guardar.
    // El boton dice "Guardar relectura" cuando el libro ya tiene una lectura
    // terminada (aviso de relectura, 18-12-2026). A esta prueba le da igual
    // cual de los dos sea: lo suyo es a donde se vuelve. El rotulo lo vigila
    // smoke49.
    await page.click('button:has-text("Guardar lectura"), button:has-text("Guardar relectura")');
    await page.waitForURL(`${BASE}/libros/${workId}`, { timeout: 30000 });
    if (!page.url().startsWith(BASE)) {
      throw new Error(`Open redirect: ha salido a ${page.url()}`);
    }
    await shot('45-3-redirect-externo-filtrado');

    // 3b. El selector de estado: elegir "Pendiente" esconde lo que es de una
    //     lectura (no se puede valorar lo que no has leído) y guarda igual.
    await page.goto(`${BASE}/libros/${workId}/leido`, { waitUntil: 'networkidle' });
    await page.waitForSelector('input[name="rating_estrellas"]', { timeout: 30000 });
    await page.click('label:has(input[name="estado"][value="pendiente"])');
    if ((await page.locator('input[name="rating_estrellas"]').count()) > 0) {
      throw new Error('Con "Pendiente" se sigue pudiendo valorar');
    }
    await page.click('button:has-text("Guardar en mi biblioteca")');
    await page.waitForURL(`${BASE}/libros/${workId}`, { timeout: 30000 });
    await page.goto(`${BASE}/biblioteca?estado=pendientes`, { waitUntil: 'networkidle' });
    if (!(await page.locator('body').innerText()).includes(titulo)) {
      throw new Error('El libro no ha ido a Pendientes');
    }
    await shot('45-4-guardado-como-pendiente');

    // 4. "//" tampoco cuela (protocolo relativo).
    await page.goto(
      `${BASE}/libros/${workId}/leido?volver=${encodeURIComponent('//example.com/x')}`,
      { waitUntil: 'networkidle' }
    );
    const href2 = await page.locator('a:has-text("Cancelar")').getAttribute('href');
    if (href2 !== `/libros/${workId}`) {
      throw new Error(`Un "volver" con // no se ha filtrado: ${href2}`);
    }

    console.log('OK: se vuelve a la pantalla de origen y "volver" no es un open redirect.');
    console.log('alice:', aliceUser, '| bob:', bobUser, '| obra:', workId);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR45-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
