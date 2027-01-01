// Comentarios en Actividad (15-12-2026): escribir, el tope de 240, el
// spoiler plegado, el aviso a quien publicó el evento, que el dueño los lee
// en la ficha de su libro, y que un tercero que ve el evento lee el
// comentario de alguien que no es contacto suyo.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { registrar: altaDeCuenta } = require('./registrar');
// El titulo lo decide el buscador, asi que se lee del helper en vez de
// escribirlo a mano (20-12-2026).
const escaparRegex = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');


const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `cmt_a_${rand}`;
const bob = `cmt_b_${rand}`;
const cris = `cmt_c_${rand}`;
const shots = [];
const errores = [];

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
    p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
    return p;
  };
  const shot = async (page, n) => {
    const r = `${DIR}/${n}.png`;
    await page.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };
  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };
  // Hace contacto a `quien` con el dueño del enlace `destino`.
  const hacerContacto = async (pInvitado, pDuenyo, invitado, destino) => {
    await pInvitado.goto(`${BASE}/i/${destino}`, { waitUntil: 'networkidle' });
    await pInvitado.waitForTimeout(2000);
    await pDuenyo.goto(`${BASE}/perfil/${invitado}`, { waitUntil: 'networkidle' });
    await pDuenyo.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await pDuenyo.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pDuenyo.waitForTimeout(2500);
  };
  const comentar = async (page, texto, conSpoiler) => {
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    await page.locator('button:has-text("Comentar")').locator('visible=true').first().click();
    const caja = page.locator('textarea[id^="comentario-"]').locator('visible=true').first();
    await caja.fill(texto);
    if (conSpoiler) {
      await page
        .locator('label:has-text("Contiene spoiler") input[type="checkbox"]')
        .locator('visible=true')
        .first()
        .check();
    }
    await page.locator('button:has-text("Publicar")').locator('visible=true').first().click();
    await page.waitForTimeout(2500);
  };

  let pa, pb, pc;
  try {
    pa = await ctx();
    pb = await ctx();
    pc = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    await registrar(pc, cris);
    console.log('1. tres cuentas creadas');

    // Bob comparte un alta.
    const urlLibro = await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    console.log('2. Bob comparte un alta');

    // Ana y Cris son contactos de Bob, pero NO entre ellas.
    await hacerContacto(pa, pb, ana, bob);
    await hacerContacto(pc, pb, cris, bob);
    console.log('3. Ana y Cris son contactos de Bob, pero no entre ellas');

    // 4. Ana comenta.
    await comentar(pa, 'Lo empecé ayer y no lo suelto', false);
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    let texto = await pa.locator('main').first().innerText();
    const sale = texto.includes('Lo empecé ayer y no lo suelto');
    console.log(`4. el comentario de Ana aparece en su feed: ${sale}`);
    if (!sale) throw new Error(`No se ve el comentario: ${texto.slice(0, 300)}`);
    await shot(pa, 's34-01-comentario-ana');

    // 5. Cris, que no conoce a Ana, lo lee igual: ve el evento de Bob.
    await pc.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pc.waitForTimeout(2500);
    texto = await pc.locator('main').first().innerText();
    const loVeCris = texto.includes('Lo empecé ayer y no lo suelto');
    console.log(`5. Cris, que no es contacto de Ana, ve su comentario: ${loVeCris}`);
    if (!loVeCris) throw new Error(`Cris no lo ve: ${texto.slice(0, 300)}`);
    await shot(pc, 's34-02-lo-ve-cris');

    // 6. A Bob le avisa.
    await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    texto = await pb.locator('main').first().innerText();
    const avisa = new RegExp(`ha comentado en «${escaparRegex(anadirDesdeBuscar.titulo)}»`).test(texto);
    console.log(`6. a Bob le avisa el comentario: ${avisa}`);
    if (!avisa) throw new Error(`Sin aviso: ${texto.slice(0, 300)}`);
    await shot(pb, 's34-03-aviso');

    // 7. Bob lo lee en la ficha de su libro, no en el feed.
    const ficha = urlLibro.replace(/\/compartir.*$/, '');
    await pb.goto(ficha, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    texto = await pb.locator('main').first().innerText();
    const enFicha =
      texto.includes('Comentarios de tus contactos') &&
      texto.includes('Lo empecé ayer y no lo suelto');
    console.log(`7. Bob lo lee en la ficha de su libro: ${enFicha}`);
    if (!enFicha) throw new Error(`No está en la ficha: ${texto.slice(0, 400)}`);
    await shot(pb, 's34-04-ficha-bob');

    // 8. El tope de 240: el textarea no deja escribir más.
    await pc.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pc.waitForTimeout(2500);
    await pc.locator('button:has-text("Comentar")').locator('visible=true').first().click();
    const caja = pc.locator('textarea[id^="comentario-"]').locator('visible=true').first();
    await caja.fill('x'.repeat(300));
    const largo = (await caja.inputValue()).length;
    console.log(`8. el tope de 240 se respeta en el campo: ${largo === 240} (${largo})`);
    if (largo !== 240) throw new Error(`El campo admite ${largo} caracteres`);

    // 9. Un comentario con spoiler sale plegado.
    await caja.fill('Al final se muere todo el mundo');
    await pc
      .locator('label:has-text("Contiene spoiler") input[type="checkbox"]')
      .locator('visible=true')
      .first()
      .check();
    await pc.locator('button:has-text("Publicar")').locator('visible=true').first().click();
    await pc.waitForTimeout(2500);
    await pc.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pc.waitForTimeout(2500);
    texto = await pc.locator('main').first().innerText();
    const plegado =
      texto.includes('Contiene spoilers · mostrar') &&
      !texto.includes('Al final se muere todo el mundo');
    console.log(`9. el comentario con spoiler sale plegado: ${plegado}`);
    if (!plegado) throw new Error(`No está plegado: ${texto.slice(0, 400)}`);
    await shot(pc, 's34-05-spoiler');

    // 10. Bob, dueño del evento, borra el comentario de Cris desde su ficha.
    await pb.goto(ficha, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    const borrar = pb.locator('button[aria-label="Borrar comentario"]').locator('visible=true');
    const cuantos = await borrar.count();
    if (cuantos < 2) throw new Error(`Bob solo puede borrar ${cuantos} comentarios, esperaba 2`);
    await borrar.last().click();
    await pb.waitForTimeout(2500);
    await pb.goto(ficha, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    texto = await pb.locator('main').first().innerText();
    const borrado = !texto.includes('Al final se muere todo el mundo');
    console.log(`10. el dueño del evento puede borrar un comentario ajeno: ${borrado}`);
    if (!borrado) throw new Error('El comentario sigue ahí tras borrarlo');
    await shot(pb, 's34-06-borrado');

    console.log('\nOK: comentarios con spoiler, tope de 240, aviso, ficha propia y borrado.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR34-ana');
    if (pb) await shot(pb, 'ERROR34-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
