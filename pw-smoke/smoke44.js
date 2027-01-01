// smoke44: las tres acciones serias de un perfil piden confirmación, se
// puede bloquear y reportar a un DESCONOCIDO, y reportar ofrece bloquear
// al final (17-12-2026).

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `acca_${rand}`;
const aliceEmail = `${aliceUser}@gmail.com`;
const bobUser = `accb_${rand}`;
const bobEmail = `${bobUser}@gmail.com`;
const carolUser = `accc_${rand}`;
const carolEmail = `${carolUser}@gmail.com`;
const password = 'ClaveSegura123';
const motivo = `Spam insistente ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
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
      page.waitForURL(BASE + '/', { timeout: 15000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  try {
    await registrar(bobUser, bobEmail);
    await logout();
    await registrar(carolUser, carolEmail);
    await logout();
    await registrar(aliceUser, aliceEmail);

    // ---------------------------------------------------------- desconocido
    // 1. Carol es una desconocida: hasta hoy su ficha solo ofrecía "Añadir
    //    contacto" y no se le podía hacer nada más.
    await page.goto(`${BASE}/perfil/${carolUser}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button:has-text("Bloquear")', { timeout: 15000 });
    if ((await page.locator('button:has-text("Reportar")').count()) === 0) {
      throw new Error('Un desconocido no ofrece "Reportar"');
    }
    // No debe ofrecer "Quitar de mis seguidores": no te sigue. Hasta el
    // 01-01-2027 esa accion se llamaba "Eliminar contacto" (CLAUDE.md §4.24).
    if ((await page.locator('button:has-text("Quitar de mis seguidores")').count()) > 0) {
      throw new Error('Ofrece quitar de seguidores a alguien que no te sigue');
    }
    await shot('44-1-desconocido-con-acciones');

    // 2. Bloquear pide confirmación y se puede cancelar sin efecto.
    await page.click('button:has-text("Bloquear")');
    await page.waitForSelector('button:has-text("Sí, bloquear")', { timeout: 10000 });
    await shot('44-2-confirmacion');
    await page.click('button:has-text("Cancelar")');
    await page.waitForSelector('button:has-text("Sí, bloquear")', {
      state: 'detached',
      timeout: 10000,
    });
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    if ((await page.locator('body').innerText()).includes('Contactos bloqueados')) {
      throw new Error('Cancelar la confirmación ha bloqueado igualmente');
    }

    // 3. Reportar a la desconocida, y al terminar ofrece bloquear.
    await page.goto(`${BASE}/perfil/${carolUser}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Reportar")');
    await page.fill('textarea[name="reason"]', motivo);
    await page.click('button:has-text("Enviar reporte")');
    await page.waitForSelector('text=Reporte enviado', { timeout: 15000 });
    if ((await page.locator('button:has-text("Sí, bloquear")').count()) === 0) {
      throw new Error('Tras reportar no se ofrece bloquear');
    }
    await shot('44-3-reportado-ofrece-bloquear');

    // 4. Decir "No, gracias" deja el reporte pero no bloquea.
    await page.click('button:has-text("No, gracias")');
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    const trasReporte = await page.locator('body').innerText();
    if (!trasReporte.includes(motivo)) {
      throw new Error('El reporte a un desconocido no aparece en la lista');
    }
    if (trasReporte.includes('Contactos bloqueados')) {
      throw new Error('"No, gracias" ha bloqueado igualmente');
    }
    await shot('44-4-reportado-sin-bloquear');

    // ----------------------------------------------------------- seguidor
    // 5. "Quitar de mis seguidores" solo sale si el otro TE SIGUE: es lo que
    //    sustituye a "Eliminar contacto" desde el 01-01-2027 (§4.24), y ya
    //    no depende de que el vinculo sea mutuo sino de su direccion. Asi
    //    que lo provoca Bob siguiendo a Alice, no Alice a Bob.
    await logout();
    await login(bobEmail);
    await page.goto(`${BASE}/perfil/${aliceUser}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Seguir")');
    await page.waitForSelector('button:has-text("Siguiendo")', { timeout: 15000 });
    await logout();
    await login(aliceEmail);
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button:has-text("Quitar de mis seguidores")', { timeout: 15000 });
    await shot('44-5-ficha-de-seguidor');

    // 6. Quitar pide confirmacion y, confirmada, deshace el vinculo.
    await page.click('button:has-text("Quitar de mis seguidores")');
    await page.waitForSelector('button:has-text("Sí, quitar")', { timeout: 10000 });
    await page.click('button:has-text("Sí, quitar")');
    await page.waitForSelector('button:has-text("Quitar de mis seguidores")', {
      state: 'detached',
      timeout: 15000,
    });
    await shot('44-6-seguidor-quitado');

    console.log('OK: confirmaciones en las tres acciones, y se bloquea y reporta a cualquiera.');
    console.log('alice:', aliceUser, '| bob:', bobUser, '| carol:', carolUser);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR44-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
