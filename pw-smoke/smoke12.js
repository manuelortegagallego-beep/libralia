require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');

const { registrar } = require('./registrar');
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
    await registrar(page, BASE, { username: username, email: email, password: password });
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

    // Alice, sin ser todavía contacto de Bob, no ve nada en su feed.
    await login(aliceEmail);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    let body = await page.innerText('body');
    if (body.includes(titulo)) {
      throw new Error('Alice ve la actividad de Bob antes de ser su contacto');
    }
    await shot('38-feed-vacio-sin-contacto');

    // Alice envía solicitud, Bob la acepta.
    await pedirContacto(page, BASE, bobUser);
    await logout();

    await login(bobEmail);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await page.click(`a:has-text("${aliceUser}")`);
    await Promise.all([
      page.waitForSelector('text="Contacto"'),
      page.click('button:has-text("Aceptar")'),
    ]);
    await logout();

    // Alice ya es contacto de Bob: ahora ve su actividad en el feed.
    await login(aliceEmail);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(titulo)) {
      throw new Error('Alice, ya contacto, no ve el libro de Bob en el feed');
    }
    if (!body.includes('5,0 / 5')) {
      throw new Error('No se ve la valoración de Bob en el feed');
    }
    if (!body.includes('Terminó de leer') && !body.includes('Añadió a su biblioteca')) {
      throw new Error('No se describe el evento de Bob en el feed');
    }
    await shot('39-feed-con-actividad-de-bob');

    console.log('OK: feed de contactos (altas + lecturas, con opt-in) funcionó.');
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
