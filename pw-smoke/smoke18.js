require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `alice18_${rand}`;
const bobUser = `bob18_${rand}`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const shots = [];
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const shot = async (n) => { const p = `${DIR}/${n}.png`; await page.screenshot({ path: p }); shots.push(p); };

  async function registrar(u) {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${u}`, { timeout: 10000 });
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 10000 });
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(BASE + '/', { timeout: 15000 }), page.click('button[type="submit"]')]);
  }
  // Añade desde el catálogo externo (así el libro trae portada) y confirma
  // el compartir si la app lo pregunta.
  async function anadirDeCatalogo(consulta, estado) {
    return anadirDesdeBuscar(page, BASE, consulta, `${estado}`);
  }

  try {
    await registrar(aliceUser);
    await logout();
    await registrar(bobUser);

    // Bob comparte su actividad.
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });

    // Tres eventos distintos, con portada: un "lo quiero", un "pendiente" y
    // una lectura terminada con valoración y reseña.
    await anadirDeCatalogo('Los asquerosos Santiago Lorenzo', 'lo_quiero');
    await anadirDeCatalogo('El infinito en un junco', 'pendiente');

    // La valoración y la reseña van en el mismo formulario desplegado
    // (19-12-2026): ya no hay una segunda pantalla.
    const ficha = await anadirDesdeBuscar(page, BASE, 'Feria Ana Iris Simon', 'leido', {
      estrellas: '4,0 de 5 estrellas',
      resena: 'Una memoria de la España rural que se lee de un tirón.',
    });
    if (!ficha) throw new Error('no se pudo dar de alta el libro leído');
    await logout();

    // Alice se hace contacto de Bob.
    await login(aliceUser);
    await seguirA(page, BASE, bobUser);
    await logout();

    await login(bobUser);
    // Aqui se aceptaba la solicitud. Ya no hace falta: el perfil de la
    // otra cuenta nace publico, asi que seguirla se acepta al insertar
    // y la pestana "Solicitudes" ni se pinta (CLAUDE.md §4.24).
    await logout();

    // Alice ve la actividad de Bob, con portadas y fechas.
    await login(aliceUser);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text="Actividad"', { timeout: 10000 });
    const body = await page.innerText('body');

    // No se compara el título: Google decide qué edición devuelve. Lo que
    // importa es que aparezcan los tres tipos de evento.
    for (const esperado of ['Quiere leer', 'Lo tiene pendiente', 'Terminó de leer']) {
      if (!body.includes(esperado)) throw new Error(`Falta el evento "${esperado}" en la actividad`);
    }
    // LA TARJETA DE ACTIVIDAD YA NO PINTA EL CHIP "4,0 / 5". Al pasar a la
    // portada de 104x146 (§12, 27-12-2026) la columna de texto se estrecho y
    // ese chip se comia el ancho: quedan las estrellas, y el valor sigue
    // leyendose en voz alta porque `Estrellas` lo deja en un `sr-only`. Se
    // comprueba ahi, que es donde de verdad consta.
    if (!(await page.locator('text=4,0 de 5').count())) {
      throw new Error('No se ve la valoración en la actividad');
    }
    if (!body.includes('España rural')) throw new Error('No se ve la reseña en la actividad');
    if (!/ahora|hace \d+ min|hace \d+ h/.test(body)) {
      throw new Error('No se ve la fecha relativa de los eventos');
    }
    const portadas = await page.locator('main li img').count();
    if (portadas === 0) throw new Error('Ningún evento muestra portada');

    await shot('s18-01-actividad-poblada');
    console.log(`OK: actividad con ${portadas} portadas, fechas relativas y eventos de un contacto.`);
    console.log('alice:', aliceUser, '| bob:', bobUser);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    console.log('url:', page.url());
    await shot('ERROR18-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
