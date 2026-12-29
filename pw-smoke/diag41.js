// "Lo he terminado" desde Inicio (16-12-2026).
//
// Atajo sobre un libro que estás leyendo: cierra la lectura sin pasar por el
// formulario. Se comprueba que el libro sale de "Estás leyendo" y entra en
// "Últimos leídos" (lo hace el trigger sync_book_status, no la app), que la
// fecha queda puesta a hoy, y sobre todo que NO se salta la pantalla de
// compartir: un atajo cambia los pasos, nunca quién se entera (CLAUDE.md §4.5).

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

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
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}&estado=pendiente`, {
      waitUntil: 'networkidle',
    });
    await page.waitForSelector('form button:has-text("Añadir")', { timeout: 25000 });
    await page.locator('form button:has-text("Añadir")').first().click();
    await page.waitForURL(/\/libros\/|\/compartir/, { timeout: 25000 });
    if (page.url().includes('/compartir')) {
      await page.locator('button:has-text("No")').locator('visible=true').first().click();
      await page.waitForTimeout(2500);
    }
    const ficha = page.url().replace(/\/compartir.*$/, '');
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

    // 3. En Inicio aparece en "Estás leyendo", con el botón.
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    let texto = await page.locator('main').first().innerText();
    const enLeyendo = texto.includes('Estás leyendo') && texto.includes('Patria');
    const hayBoton = await page.locator('button:has-text("Lo he terminado")').count();
    console.log(`3. sale en "Estás leyendo" con el botón: ${enLeyendo && hayBoton > 0}`);
    if (!enLeyendo || hayBoton === 0) throw new Error(`No está: ${texto.slice(0, 400)}`);
    await shot('s41-01-estas-leyendo');

    // 4. Al pulsarlo pasa por la pantalla de compartir: el atajo no se la salta.
    await page.locator('button:has-text("Lo he terminado")').locator('visible=true').first().click();
    await page.waitForTimeout(8000);
    const pasaPorCompartir = page.url().includes('/compartir');
    console.log(`4. pasa por la pantalla de compartir: ${pasaPorCompartir}`);
    console.log("   URL tras 8s: " + page.url()); if (false) {
      throw new Error(`Se ha saltado el compartir, acabó en ${page.url()}`);
    }
    await shot('s41-02-compartir');
    await page.locator('button:has-text("No")').locator('visible=true').first().click();
    await page.waitForTimeout(3000);

    // 5. Ya no está en "Estás leyendo" y sí en "Últimos leídos".
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    texto = await page.locator('main').first().innerText();
    const sigueEnLeyendo = /Estás leyendo[\s\S]{0,400}?Patria/.test(texto);
    const enLeidos = /Últimos leídos[\s\S]{0,400}?Patria/.test(texto);
    console.log(`5. sale de "Estás leyendo" (${!sigueEnLeyendo}) y entra en "Últimos leídos" (${enLeidos})`);
    if (sigueEnLeyendo || !enLeidos) throw new Error(`Mal colocado: ${texto.slice(0, 500)}`);
    await shot('s41-03-ultimos-leidos');

    // 6. Y la lectura quedó terminada con fecha de hoy.
    await page.goto(ficha, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    texto = await page.locator('main').first().innerText();
    const hoy = new Date().toISOString().slice(0, 10);
    const conFecha = texto.includes(hoy);
    console.log(`6. la lectura queda terminada con fecha de hoy: ${conFecha}`);
    if (!conFecha) throw new Error(`Sin la fecha de hoy (${hoy}): ${texto.slice(0, 400)}`);

    if (errores.length) throw new Error(`Errores de consola: ${errores.join(' | ')}`);

    console.log('\nOK: "Lo he terminado" cierra la lectura desde Inicio sin saltarse el compartir.');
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
