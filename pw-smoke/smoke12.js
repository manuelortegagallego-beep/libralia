require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `alice_${rand}`;
const aliceEmail = `${aliceUser}@gmail.com`;
const bobUser = `bob_${rand}`;
const bobEmail = `${bobUser}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro del feed ${rand}`;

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

  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
  }

  async function logout() {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 10000 });
  }

  async function login(email) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 15000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  try {
    await registrar(aliceUser, aliceEmail);
    await logout();
    await registrar(bobUser, bobEmail);

    // Bob activa "compartir actividad" y su visibilidad por defecto en "contactos".
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });

    // Bob añade un libro "leído" con valoración.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });
    await page.click('label:has-text("5,0 de 5 estrellas")');
    await page.click('button[type="submit"]');
    // Desde el 16-12-2026 no hay pantalla de confirmación: con "compartir
    // actividad" activo y la visibilidad por defecto en contactos, la lectura
    // entra en el feed sola y se va derecho a la ficha (CLAUDE.md §4.5).
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });
    await logout();

    // Alice, sin seguir todavía a Bob, no ve nada en su feed.
    await login(aliceEmail);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    let body = await page.innerText('body');
    if (body.includes(titulo)) {
      throw new Error('Alice ve la actividad de Bob antes de seguirle');
    }
    await shot('38-feed-vacio-sin-seguir');

    // Alice sigue a Bob. UN SOLO PASO Y UNA SOLA SESION desde el 01-01-2027
    // (CLAUDE.md §4.24): el perfil de Bob nace publico, asi que el trigger
    // acepta el seguimiento al insertarlo y no hay solicitud que atender. Lo
    // que habia aqui —Alice pide, logout, Bob entra y acepta en
    // ?tab=solicitudes, logout— ya no se puede hacer: esa pestaña solo se
    // pinta con el perfil propio en privado.
    if ((await seguirA(page, BASE, bobUser)) !== 'sigo') {
      throw new Error('Seguir a un perfil publico deberia aceptarse al momento');
    }

    // Alice ya sigue a Bob: ahora ve su actividad en el feed.
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(titulo)) {
      throw new Error('Alice, que ya le sigue, no ve el libro de Bob en el feed');
    }
    // La tarjeta de Actividad dejo de pintar el «5,0 / 5» el 27-12-2026: con
    // la portada a 104 px ese chip se comia el ancho, y el numero quedo en un
    // `sr-only` (CLAUDE.md §12). Esta linea buscaba el chip, o sea afirmaba
    // una regla derogada; se reescribe, no se silencia, y de paso pasa a
    // comprobar lo que de verdad importa: que la valoracion se sigue
    // anunciando a quien usa lector de pantalla.
    if (!(await page.locator('text=5,0 de 5').count())) {
      throw new Error('No se anuncia la valoracion de Bob en el feed');
    }
    if (!body.includes('Terminó de leer') && !body.includes('Añadió a su biblioteca')) {
      throw new Error('No se describe el evento de Bob en el feed');
    }
    await shot('39-feed-con-actividad-de-bob');

    console.log('OK: feed de quien sigues (altas + lecturas, con opt-in) funciono.');
    console.log('alice:', aliceUser, '| bob:', bobUser, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR12-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
