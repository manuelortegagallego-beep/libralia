// "Lo he terminado" desde Inicio (16-12-2026).
//
// Atajo sobre un libro que estás leyendo: lleva al formulario de siempre
// (/libros/<id>/leido), que ya sabe cerrar la sesión abierta en vez de abrir
// otra. Se comprueba que desde ahí se puede valorar, que el libro sale de
// "Estás leyendo" y entra en "Últimos leídos" (lo hace el trigger
// reading_sessions_sync_status, no la app), y sobre todo que NO se salta la
// pantalla de compartir: un atajo cambia los pasos, nunca quién se entera
// (CLAUDE.md §4.5).
//
// Lo que de verdad vigila: que no se crea una lectura duplicada dejando la
// abierta colgando. Por eso el paso 5 cuenta las lecturas de la ficha.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const usuario = `fin_${rand}`;
const shots = [];
const errores = [];

const RUIDO_DE_DESARROLLO = /Failed to execute 'measure' on 'Performance'/;

(async () => {
  const browser = await chromium.launch();
  let page;
  try {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    page = await c.newPage();
    const anotar = (t) => {
      if (!RUIDO_DE_DESARROLLO.test(t)) errores.push(t.slice(0, 180));
    };
    page.on('console', (m) => m.type() === 'error' && anotar(m.text()));
    page.on('pageerror', (e) => anotar(String(e)));
    const shot = async (n) => {
      const r = `${DIR}/${n}.png`;
      await page.screenshot({ path: r, fullPage: true });
      shots.push(r);
    };

    await registrar(page, BASE, { username: usuario, email: `${usuario}@gmail.com`, password: 'ClaveSegura123' });
    console.log('1. cuenta creada');

    // Un libro, y a "leyendo".
    const ficha = await anadirDesdeBuscar(page, BASE, 'Patria Aramburu', 'pendiente');
    await page.goto(ficha, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    await page.locator('button:has-text("Leyendo"), a:has-text("Leyendo")')
      .locator('visible=true')
      .first()
      .click();
    await page.waitForTimeout(3000);
    if (page.url().includes('/compartir')) {
      await page.locator('button:has-text("No")').locator('visible=true').first().click();
      await page.waitForTimeout(2500);
    }
    console.log('2. el libro está "leyendo"');

    // 3. En Inicio aparece en "Estás leyendo", con el atajo.
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    // Se espera al titular, no un rato fijo: la portada entera va dentro de
    // un <Suspense> y con la batería en marcha 2,5 s no siempre bastaban,
    // así que esto daba rojos que no eran de la app.
    await page.waitForSelector('h2:has-text("Estás leyendo")', { timeout: 25000 });
    let texto = await page.locator('main').first().innerText();
    const enLeyendo = texto.includes('Estás leyendo') && texto.includes('Patria');
    const atajo = page.locator('a:has-text("Lo he terminado")').locator('visible=true');
    const hayAtajo = await atajo.count();
    console.log(`3. sale en "Estás leyendo" con el atajo: ${enLeyendo && hayAtajo > 0}`);
    if (!enLeyendo || hayAtajo === 0) throw new Error(`No está: ${texto.slice(0, 400)}`);
    await shot('s41-01-estas-leyendo');

    // 4. Lleva al formulario de siempre, con valoración y reseña.
    await atajo.first().click();
    await page.waitForURL(/\/libros\/[^/]+\/leido/, { timeout: 25000 });
    // Se espera al campo, no un rato fijo: la pantalla llega con "Cargando…"
    // y el formulario entra después, por el Suspense (CLAUDE.md §4.10).
    await page.waitForSelector('input[name="rating_estrellas"]', { timeout: 25000 });
    const formulario = await page.locator('main').first().innerText();
    const hayCampos =
      (await page.locator('input[name="rating_estrellas"]').count()) > 0 &&
      (await page.locator('textarea[name="review"]').count()) > 0 &&
      (await page.locator('textarea[name="personal_note"]').count()) > 0;
    console.log(`4. lleva al formulario con valoración, reseña y nota: ${hayCampos}`);
    if (!hayCampos) throw new Error(`Formulario incompleto: ${formulario.slice(0, 400)}`);
    await shot('s41-02-formulario');

    // Se valora y se guarda: el camino que antes no existía.
    await page.locator('input[name="rating_estrellas"][value="4"]').first().check({ force: true });
    await page.fill('textarea[name="review"]', 'Me ha durado dos semanas.');
    await page.locator('button[type="submit"]').locator('visible=true').first().click();

    // 5. Al guardar va derecho a la ficha. Desde el 16-12-2026 ya no hay
    // pantalla de "¿quieres compartirlo?": lo decide el toggle de
    // visibilidad del propio formulario (CLAUDE.md §4.5).
    // El patrón excluye la propia /leido: con /libros/ a secas, waitForURL
    // casaba con la página en la que ya estábamos y volvía sin esperar nada.
    await page
      .waitForURL(/\/compartir|\/libros\/[^/]+$/, { timeout: 25000 })
      .catch(() => {});
    const pasaPorCompartir = page.url().includes('/compartir');
    console.log(`5. ya no pregunta por compartir: ${!pasaPorCompartir}`);
    if (pasaPorCompartir) {
      throw new Error(`Sigue preguntando por compartir: ${page.url()}`);
    }
    await shot('s41-03-tras-guardar');
    await page.waitForTimeout(2000);

    // 6. Ya no está en "Estás leyendo" y sí en "Últimos leídos".
    // Se mide cada <section> por separado: las dos van seguidas, así que una
    // expresión regular sobre el texto de la página entera salta del titular de
    // una al libro de la otra y da verde (o rojo) sin mirar dónde está de verdad.
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    const seccion = async (titulo) => {
      const s = page.locator('section').filter({ hasText: titulo }).first();
      return (await s.count()) === 0 ? '' : await s.innerText();
    };
    const sigueEnLeyendo = (await seccion('Estás leyendo')).includes('Patria');
    const enLeidos = (await seccion('Últimos leídos')).includes('Patria');
    texto = await page.locator('main').first().innerText();
    console.log(`6. sale de "Estás leyendo" (${!sigueEnLeyendo}) y entra en "Últimos leídos" (${enLeidos})`);
    if (sigueEnLeyendo || !enLeidos) throw new Error(`Mal colocado: ${texto.slice(0, 500)}`);
    await shot('s41-04-ultimos-leidos');

    // 7. En la ficha está la valoración, y UNA sola lectura: el formulario
    // cerró la sesión abierta en vez de abrir otra y dejar la primera viva.
    await page.goto(ficha, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    texto = await page.locator('main').first().innerText();
    const conValoracion = texto.includes('4') && /4[.,]0?\s*\/\s*5/.test(texto);
    // La reseña, en la ficha, está dentro del textarea de "Guardar cambios":
    // es un valor, no texto de la página, así que innerText no la ve.
    const conResena = (await page.locator('textarea[name="review"]').count())
      ? ((await page.locator('textarea[name="review"]').first().inputValue()) || '').includes(
          'Me ha durado dos semanas'
        )
      : texto.includes('Me ha durado dos semanas');
    const lecturas = await page.locator('text=/Lecturas anteriores/i').count();
    console.log(
      `7. guarda la valoración (${conValoracion}), la reseña (${conResena}) y no duplica la lectura (${lecturas === 0})`
    );
    if (!conValoracion || !conResena) {
      throw new Error(`Sin valoración o reseña: ${texto.slice(0, 500)}`);
    }
    if (lecturas !== 0) {
      throw new Error(`Hay lecturas anteriores: se ha duplicado la sesión en vez de cerrarla.`);
    }

    if (errores.length) throw new Error(`Errores de consola: ${errores.join(' | ')}`);

    console.log(
      '\nOK: "Lo he terminado" lleva al formulario, valora y cierra la sesión abierta sin duplicarla.'
    );
    console.log(`username: ${usuario}`);
    console.log(`screenshots: ${shots.join(', ')}`);
  } catch (e) {
    console.log(`\nFALLO: ${e.message}`);
    if (errores.length) console.log(`consola: ${errores.join(' | ')}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
