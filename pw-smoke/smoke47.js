// smoke47: guardar un libro desde Actividad devuelve a LA MISMA FILA, no al
// principio de la lista (18-12-2026).
//
// El ancla ya viajaba bien; lo que fallaba es que /actividad pinta su lista
// dentro de un <Suspense>, asi que cuando el navegador intenta colocarse en
// #ev-<id> ese <li> todavia no existe. Lo arregla <IrAlAncla/>, que hace el
// salto cuando la lista ya esta montada.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');

const { pulsarEnLibro } = require('./accion-de-libro');
const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `anc_a${rand}`, B = `anc_b${rand}`;
const password = 'ClaveSegura123';
const LIBROS = [1, 2, 3, 4, 5].map((n) => `Ancla libro ${n} ${rand}`);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  const shot = (n) => page.screenshot({ path: `${DIR}/${n}.png` });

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

  try {
    await registrar(B);
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'domcontentloaded' });
    await page.locator('label:has(input[name="default_visibility"][value="contacts"])').first().click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.');
    // Se guarda el id de cada obra: hace falta abajo para entrar al
    // formulario por su URL (ver el paso del ancla).
    const idPorTitulo = new Map();
    for (const t of LIBROS) {
      await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'domcontentloaded' });
      await page.fill('#original_title', t);
      await page.fill('#autor', 'Autora de prueba');
      await page.check('input[name="estado"][value="pendiente"]');
      await page.click('button[type="submit"]');
      await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
      idPorTitulo.set(t, page.url().split('/').pop());
    }
    await logout();

    await registrar(A);
    await seguirA(page, BASE, B);
    await logout();
    await login(B);
    // Aqui se aceptaba la solicitud. Ya no hace falta: el perfil de la
    // otra cuenta nace publico, asi que seguirla se acepta al insertar
    // y la pestana "Solicitudes" ni se pinta (CLAUDE.md §4.24).
    await logout();

    await login(A);
    await page.goto(`${BASE}/actividad`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`text=${LIBROS[0]}`);

    // El ULTIMO evento de la lista: el que obliga a bajar del todo.
    const ultimo = page.locator('li[id^="ev-"]').last();
    const ancla = await ultimo.getAttribute('id');
    await ultimo.scrollIntoViewIfNeeded();
    const scrollAntes = await page.evaluate(() => window.scrollY);
    if (scrollAntes < 100) throw new Error(`la lista no tiene scroll suficiente (${scrollAntes})`);

    // SE ENTRA AL FORMULARIO POR SU URL, y no por un boton (02-01-2027).
    // Desde el 31-12-2026 "Lo he leído" guarda de un toque y no sale de la
    // pantalla (§4.23), y el 02-01-2027 se retiro del modal el enlace
    // "Añadir valoración y reseña" que si llevaba alli. O sea que ya no
    // queda ningun camino que SALGA de Actividad y tenga que volver, que es
    // lo que este script mide: se fabrica con `?volver=`, que es
    // exactamente lo que pone la tarjeta cuando el formulario aparece por la
    // otra via que queda —el aviso de relectura (§5.10)—.
    // `span.line-clamp-3` y NO `span.font-bold`: el primer `font-bold` de la
    // tarjeta es el monograma del avatar, o sea dos letras.
    const tituloUltimo = (await ultimo.locator('span.line-clamp-3').first().innerText()).trim();
    const workId = idPorTitulo.get(tituloUltimo);
    if (!workId) throw new Error(`no se encuentra la obra de «${tituloUltimo}»`);
    await page.goto(
      `${BASE}/libros/${workId}/leido?volver=${encodeURIComponent(`/actividad#${ancla}`)}`,
      { waitUntil: 'domcontentloaded' }
    );
    await page.waitForSelector('textarea[name="review"]');
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(/\/actividad/);
    await page.waitForSelector(`text=${LIBROS[0]}`);
    // El salto lo hace <IrAlAncla/> al montarse la lista.
    await page.waitForTimeout(1200);

    const scrollDespues = await page.evaluate(() => window.scrollY);
    const visible = await page.evaluate((id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.top >= -5 && r.top < window.innerHeight;
    }, ancla);
    await shot('47-vuelta-al-ancla');

    if (scrollDespues < 100) {
      throw new Error(`se vuelve al principio de la lista: scrollY=${scrollDespues} (antes ${scrollAntes})`);
    }
    if (visible !== true) {
      throw new Error(`la fila ${ancla} no queda a la vista (visible=${visible})`);
    }

    console.log(`OK smoke47 — scroll antes ${scrollAntes}, despues ${scrollDespues}, fila ${ancla} a la vista`);
    if (errors.length) console.log('ERRORES:', errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('FALLO smoke47:', e.message);
    await shot('47-error');
    console.log('url', page.url());
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
