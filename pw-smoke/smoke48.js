// smoke48: los botones de accion avisan de que estan trabajando (18-12-2026).
//
// Pulsar "Me lo apunto" no cambiaba nada en pantalla hasta que contestaba el
// servidor: en una red lenta parecia que la app no habia oido el toque. Ahora
// el boton se deshabilita, marca aria-busy y pinta una rueda encima del texto.
//
// Para verlo hace falta que la accion tarde: se retrasa a mano la peticion.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `bus_a${rand}`, B = `bus_b${rand}`;
const password = 'ClaveSegura123';
const TITULO = `Boton ocupado ${rand}`;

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
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'domcontentloaded' });
    await page.fill('#original_title', TITULO);
    await page.fill('#autor', 'Autora de prueba');
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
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
    await page.waitForSelector(`text=${TITULO}`);

    // EL BOTON VIVE DENTRO DEL MODAL DEL LIBRO desde el 28-12-2026 (§12), asi
    // que hay que abrirlo: suelto en la tarjeta ya no existe, y buscarlo a
    // secas encuentra el del <dialog> cerrado, que nunca llega a ser visible.
    const tarjeta = page.locator('li', { hasText: TITULO }).first();
    await tarjeta.locator('button').first().click();
    const modal = page.locator('dialog[open]');
    await modal.waitFor({ state: 'visible' });

    // La accion de servidor va por POST a la propia ruta: se retrasa para
    // poder mirar el boton mientras trabaja. El retraso se instala DESPUES de
    // abrir el modal, porque al abrirse dispara `obtenerSinopsis`, que es
    // otro POST a la misma URL y se quedaria esperando igual.
    await page.route('**/actividad**', async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise((r) => setTimeout(r, 2500));
      }
      await route.continue();
    });

    const boton = modal.locator('button:has-text("Me lo apunto")').first();
    if ((await boton.getAttribute('aria-busy')) === 'true') {
      throw new Error('el boton ya nace marcado como ocupado');
    }
    await boton.click();
    // Mientras la accion esta en marcha.
    await page.waitForFunction(() => {
      const b = [...document.querySelectorAll('button')].find((x) =>
        x.textContent.includes('Me lo apunto')
      );
      return b && b.getAttribute('aria-busy') === 'true' && b.disabled;
    }, null, { timeout: 5000 });
    await shot('48-boton-ocupado');

    // Y la rueda se pinta encima, sin que el boton cambie de ancho.
    const hayRueda = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) =>
        x.textContent.includes('Me lo apunto')
      );
      return !!b && !!b.querySelector('svg.animate-spin');
    });
    if (!hayRueda) throw new Error('no se pinta la rueda de espera');

    console.log('OK smoke48 — el boton se marca ocupado y pinta la rueda');
    if (errors.length) console.log('ERRORES:', errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('FALLO smoke48:', e.message);
    await shot('48-error');
    console.log('url', page.url());
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
