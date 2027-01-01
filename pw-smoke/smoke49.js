// smoke49: anadir un libro ya leido saca UNA tarjeta en el feed, no dos
// (18-12-2026), y volver al formulario avisa de que sera una relectura.
//
// Hasta hoy un solo hecho se escribia en dos tablas (user_books y
// reading_sessions) y el feed, que tiene una vista por tabla, sacaba dos
// tarjetas seguidas de la misma obra con 0,3 s de diferencia.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `dup_a${rand}`, B = `dup_b${rand}`;
const password = 'ClaveSegura123';
const LEIDO = `Entra leido ${rand}`;
const PENDIENTE = `Entra pendiente ${rand}`;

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
  // Devuelve el id de la obra.
  async function alta(titulo, estado) {
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'domcontentloaded' });
    await page.fill('#original_title', titulo);
    await page.fill('#autor', 'Autora de prueba');
    await page.check(`input[name="estado"][value="${estado}"]`);
    await page.click('button[type="submit"]');
    if (estado === 'leido') {
      await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/);
      await page.waitForSelector('textarea[name="review"]');
      await page.click('button:has-text("Guardar lectura")');
    }
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
    return page.url().match(/\/libros\/([0-9a-f-]+)/)[1];
  }

  try {
    await registrar(B);
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'domcontentloaded' });
    await page.locator('label:has(input[name="default_visibility"][value="contacts"])').first().click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.');

    // (1) Un libro que entra YA LEIDO.
    const idLeido = await alta(LEIDO, 'leido');
    // (2) Y otro que entra pendiente y se lee DESPUES: ahi si son dos hechos.
    const idPendiente = await alta(PENDIENTE, 'pendiente');
    await page.goto(`${BASE}/libros/${idPendiente}/leido`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('textarea[name="review"]');
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);

    // (3) El aviso de relectura: se vuelve al formulario del primero.
    await page.goto(`${BASE}/libros/${idLeido}/leido`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('textarea[name="review"]');
    const texto = await page.innerText('body');
    if (!texto.includes('Añadir una relectura')) {
      throw new Error('no avisa de que sera una relectura');
    }
    if (!texto.includes('Ya habías leído este libro')) {
      throw new Error('falta la explicacion de la relectura');
    }
    const boton = await page.innerText('button:has-text("Guardar relectura")');
    if (!boton.includes('Guardar relectura')) throw new Error('el boton no dice relectura');
    await shot('49-aviso-relectura');
    await logout();

    // Alice, contacto de B, mira su feed.
    await registrar(A);
    await pedirContacto(page, BASE, B);
    await logout();
    await login(B);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'domcontentloaded' });
    await page.click(`a:has-text("${A}")`);
    await Promise.all([page.waitForSelector('text="Contacto"'), page.click('button:has-text("Aceptar")')]);
    await logout();

    await login(A);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`text=${LEIDO}`);
    await shot('49-feed-sin-duplicado');

    const cuantas = async (titulo) =>
      page.locator('li[id^="ev-"]', { hasText: titulo }).count();
    const nLeido = await cuantas(LEIDO);
    const nPendiente = await cuantas(PENDIENTE);
    console.log(`   tarjetas: "entra leido" = ${nLeido}, "entra pendiente y se lee" = ${nPendiente}`);

    if (nLeido !== 1) {
      throw new Error(`un libro que entra ya leido saca ${nLeido} tarjetas, deberia sacar 1`);
    }
    // El que entro pendiente SI tiene dos hechos distintos y dos tarjetas:
    // no es retroactivo, el alta ya publicada no desaparece.
    if (nPendiente !== 2) {
      throw new Error(`el que entro pendiente saca ${nPendiente} tarjetas, deberia sacar 2`);
    }

    console.log('OK smoke49 — sin alta duplicada, y la relectura avisa');
    if (errors.length) console.log('ERRORES:', errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('FALLO smoke49:', e.message);
    await shot('49-error');
    console.log('url', page.url());
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
