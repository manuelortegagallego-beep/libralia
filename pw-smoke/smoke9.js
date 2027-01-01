require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro wishlist visibilidad ${rand}`;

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

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    // Alta como "Lo quiero" (wishlist)
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="lo_quiero"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });

    await page.waitForSelector('text=Quién ve que lo quieres o lo tienes pendiente', {
      timeout: 10000,
    });
    let body = await page.innerText('body');
    if (!body.includes('Tu estado:')) {
      throw new Error('No se ve el estado actual del libro');
    }
    await shot('30-ficha-wishlist-visibilidad-inicial');

    // Nace visible para los contactos (CLAUDE.md §4.4, desde el 13-12-2026).
    const nivelWishlist = () =>
      page.locator('input[name="wishlist_visibility"]:checked').getAttribute('value');
    const inicial = await nivelWishlist();
    // PUBLICA desde el 01-01-2027: el default de `profiles.default_visibility`
    // paso a 'public' con la apertura (CLAUDE.md §4.24) y de ahi sale la de
    // cada libro nuevo (§4.4). Decia 'contacts', que era el default anterior:
    // se reescribe, no se silencia.
    if (inicial !== 'public') {
      throw new Error(`Esperaba "public" por defecto, la wishlist nace en "${inicial}"`);
    }

    // Cambiar la visibilidad de la wishlist a "Privado", de forma independiente
    // de la visibilidad del libro/lecturas. El toggle guarda al elegir.
    await Promise.all([
      page.waitForURL(/\/libros\/[0-9a-f-]+$/),
      page
        .locator('label:has(input[name="wishlist_visibility"][value="private"])')
        .first()
        .click(),
    ]);
    await page.waitForSelector('input[name="wishlist_visibility"]', { timeout: 10000 });
    const valorTrasGuardar = await nivelWishlist();
    if (valorTrasGuardar !== 'private') {
      throw new Error(`Esperaba "private", la wishlist_visibility guardada es "${valorTrasGuardar}"`);
    }
    await shot('31-ficha-wishlist-visibilidad-privada');

    // Persiste tras recargar
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('input[name="wishlist_visibility"]', { timeout: 10000 });
    const valorTrasRecargar = await nivelWishlist();
    if (valorTrasRecargar !== 'private') {
      throw new Error('La visibilidad de la wishlist no persiste tras recargar');
    }

    console.log('OK: visibilidad independiente de wishlist/pendiente funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR9-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
