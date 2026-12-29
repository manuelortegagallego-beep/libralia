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
const tituloA = `Libro compartido ${rand}`;
const tituloB = `Libro no compartido ${rand}`;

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

    // Bob activa "compartir actividad" y pone su visibilidad por defecto en
    // "contactos" (si no, el feed no podría mostrar nada: la visibilidad de
    // la lectura nunca supera la del libro, que por defecto es privada).
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });

    // Alice y Bob se hacen contactos antes de nada, para poder comprobar el
    // feed al final.
    await logout();
    await login(aliceEmail);
    await pedirContacto(page, BASE, bobUser);
    await logout();
    await login(bobEmail);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await page.click(`a:has-text("${aliceUser}")`);
    // Ojo: "text=Contacto" (sin comillas) haría match por substring con el
    // "Contactos" del menú de navegación, que ya está en la página antes de
    // aceptar. Con comillas exige texto exacto, el que solo aparece tras
    // aceptar de verdad.
    await Promise.all([
      page.waitForSelector('text="Contacto"'),
      page.click('button:has-text("Aceptar")'),
    ]);

    // Desde el 16-12-2026 no hay pantalla de "¿quieres compartirlo?": el
    // toggle de visibilidad decide también si entra en el feed, y lo escribe
    // un trigger (CLAUDE.md §4.5). Lo que este guion vigila es lo de siempre
    // y lo que de verdad importa: qué acaba viendo Alice y qué no.

    // 1. Alta manual de un libro nuevo, con la visibilidad por defecto de Bob
    // (contactos): entra en el feed sin que nadie lo confirme.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', tituloA);
    await page.check('input[name="estado"][value="lo_quiero"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });
    const fichaA = page.url();
    console.log('OK: el alta va derecha a la ficha, sin preguntar');

    // 2-4. Los cambios de estado tampoco preguntan nunca más.
    for (const estado of ['Pendiente', 'Leyendo', 'Abandonado']) {
      await page.click(`button:has-text("${estado}")`);
      await page.waitForURL(fichaA, { timeout: 15000 });
      if (page.url().includes('/compartir')) {
        throw new Error(`"${estado}" ha preguntado por compartir y ya no debería`);
      }
      await page.waitForTimeout(800);
    }
    console.log('OK: los cambios de estado no preguntan');

    // 5. Un segundo libro, con Bob en PRIVADO: no debe verlo nadie. Se cambia
    // el perfil antes del alta para que nazca privado el libro y la lectura,
    // porque una lectura nunca es más pública que su libro (§4.3).
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page
      .locator('label:has(input[name="default_visibility"][value="private"])')
      .first()
      .click();
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', tituloB);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button:has-text("Guardar")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });
    await page.waitForSelector('text=Tu valoración', { timeout: 10000 });
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });
    if (page.url().includes('/compartir')) {
      throw new Error('El alta como "leído" ha preguntado por compartir');
    }
    console.log('OK: lo privado se guarda sin preguntar');

    // 6. Lo que importa: Alice ve el libro que Bob tiene abierto a contactos
    // y no ve el que guardó en privado. Nadie ha confirmado nada por el
    // camino: lo ha decidido el toggle.
    await login(aliceEmail);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    const bodyFeed = await page.innerText('body');
    if (!bodyFeed.includes(tituloA)) {
      throw new Error('Alice no ve en el feed el libro que Bob tiene para contactos');
    }
    if (bodyFeed.includes(tituloB)) {
      throw new Error('Alice ve en el feed un libro que Bob guardó en privado');
    }
    await shot('48-feed-solo-lo-compartido');

    console.log('OK: el toggle decide qué llega al feed, de principio a fin.');
    console.log('alice:', aliceUser, '| bob:', bobUser);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR16-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
