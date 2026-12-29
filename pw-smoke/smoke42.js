// El toggle decide también si se comparte (16-12-2026).
//
// Ya no hay pantalla de "¿quieres compartirlo con tus contactos?": el toggle
// Privado / Contactos decide las dos cosas y un trigger escribe
// shared_to_feed (20261226000000_compartir_segun_visibilidad.sql).
//
// Aquí se comprueba lo que se ve: que no se pregunta ni con una cosa ni con
// la otra, y que la visibilidad elegida queda guardada. Que "contactos" llega
// de verdad al feed del contacto lo prueban smoke12 y los casos 83-86 de la
// suite pgTAP.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const usuario = `priv_${rand}`;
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

    // Añade un libro y devuelve su ficha, sin compartirlo.
    const anadir = (consulta) => anadirDesdeBuscar(page, BASE, consulta, 'pendiente');

    // Marca un libro como leído con la visibilidad pedida y dice dónde acabó.
    const marcarLeido = async (ficha, visibilidad) => {
      await page.goto(`${ficha}/leido`, { waitUntil: 'networkidle' });
      await page.waitForSelector('input[name="visibility"]', { timeout: 25000 });
      await page
        .locator(`input[name="visibility"][value="${visibilidad}"]`)
        .first()
        .check({ force: true });
      await page.locator('button[type="submit"]').locator('visible=true').first().click();
      // El patrón excluye la propia /leido: con /libros/ a secas waitForURL
      // casaría con la página en la que ya estamos y volvería sin esperar.
      await page
        .waitForURL(/\/compartir|\/libros\/[^/]+$/, { timeout: 25000 })
        .catch(() => {});
      await page.waitForTimeout(1500);
      return page.url();
    };

    await registrar(page, BASE, { username: usuario, email: `${usuario}@gmail.com`, password: 'ClaveSegura123' });
    console.log('1. cuenta creada (compartir actividad nace activado)');

    // 2. Una lectura para contactos tampoco pregunta: va derecha a la ficha.
    const ficha1 = await anadir('Patria Aramburu');
    const dondeContactos = await marcarLeido(ficha1, 'contacts');
    const preguntaContactos = dondeContactos.includes('/compartir');
    console.log(`2. lectura para contactos: NO pregunta (${!preguntaContactos})`);
    if (preguntaContactos) {
      throw new Error(`Sigue preguntando por una lectura de contactos: ${dondeContactos}`);
    }
    await shot('s42-01-contactos-sin-preguntar');

    // 3. Una lectura privada NO pregunta: va derecha a la ficha.
    const ficha2 = await anadir('El infinito en un junco');
    const dondePrivado = await marcarLeido(ficha2, 'private');
    const preguntaPrivado = dondePrivado.includes('/compartir');
    console.log(`3. lectura privada: NO pregunta (${!preguntaPrivado})`);
    if (preguntaPrivado) {
      throw new Error(`Ha preguntado por compartir algo privado: ${dondePrivado}`);
    }
    if (!/\/libros\/[^/]+$/.test(dondePrivado)) {
      throw new Error(`No ha acabado en la ficha: ${dondePrivado}`);
    }
    await shot('s42-02-privado-no-pregunta');

    // 4. Y la lectura privada está guardada de verdad, privada: no es que se
    //    haya perdido por el camino.
    const textoFicha = await page.locator('main').first().innerText();
    const privadaMarcada = await page
      .locator('input[name="visibility"][value="private"]')
      .first()
      .isChecked()
      .catch(() => false);
    console.log(`4. la lectura quedó guardada y privada: ${privadaMarcada}`);
    if (!privadaMarcada) {
      throw new Error(`La lectura no quedó privada: ${textoFicha.slice(0, 400)}`);
    }

    // 5. Un alta con el perfil en privado tampoco pregunta (la otra rama:
    //    ahí manda user_books.visibility, no la de una lectura).
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('input[name="default_visibility"]', { timeout: 25000 });
    await page
      .locator('input[name="default_visibility"][value="private"]')
      .first()
      .check({ force: true });
    await page.locator('button[type="submit"]').locator('visible=true').first().click();
    await page.waitForTimeout(3000);

    await anadirDesdeBuscar(page, BASE, 'La sombra del viento', 'pendiente');
    await page.waitForTimeout(1500);
    const altaPrivadaPregunta = page.url().includes('/compartir');
    console.log(`5. alta con el perfil en privado: NO pregunta (${!altaPrivadaPregunta})`);
    if (altaPrivadaPregunta) {
      throw new Error(`Ha preguntado por compartir un alta privada: ${page.url()}`);
    }
    await shot('s42-03-alta-privada');

    if (errores.length) throw new Error(`Errores de consola: ${errores.join(' | ')}`);

    console.log('\nOK: el toggle decide y ya no se pregunta por compartir en ningún caso.');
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
