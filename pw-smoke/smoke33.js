// El aviso dice QUÉ reacción fue: "También le encanta «X»" en vez de "Ha
// reaccionado a «X»". Y si se retira la reacción, el aviso se va.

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
const ana = `rkn_a_${rand}`;
const bob = `rkn_b_${rand}`;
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
  const avisosDeBob = async (pb) => {
    await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    return pb.locator('main').first().innerText();
  };

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    console.log('2. Bob comparte un alta');

    await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await pb.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pb.waitForTimeout(2500);
    console.log('3. son contactos');

    // 4. Ana le da "me encanta".
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa.locator('button[aria-label="Me encanta"]').locator('visible=true').first().click();
    await pa.waitForTimeout(2500);
    console.log('4. Ana reacciona con "me encanta"');

    // 5. Bob lo lee tal cual, no un "ha reaccionado" genérico.
    let avisos = await avisosDeBob(pb);
    const T = escaparRegex(anadirDesdeBuscar.titulo);
    const encanta = new RegExp(`también le encanta «${T}»`).test(avisos);
    console.log(`5. el aviso dice "también le encanta «${anadirDesdeBuscar.titulo}»": ${encanta}`);
    if (!encanta) throw new Error(`Aviso inesperado: ${avisos.slice(0, 200)}`);
    if (/ha reaccionado/.test(avisos)) throw new Error('Sigue el texto genérico');
    await shot(pb, 's33-01-le-encanta');

    // 6. Cambia a "yo también lo leí": el aviso cambia con ella.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa
      .locator('button[aria-label="Yo también lo leí"]')
      .locator('visible=true')
      .first()
      .click();
    await pa.waitForTimeout(2500);
    avisos = await avisosDeBob(pb);
    const leido = new RegExp(`también ha leído «${T}»`).test(avisos);
    console.log(`6. al cambiar de reacción: "también ha leído «${anadirDesdeBuscar.titulo}»": ${leido}`);
    if (!leido) throw new Error(`No ha cambiado el aviso: ${avisos.slice(0, 200)}`);
    if (/también le encanta/.test(avisos)) throw new Error('Han quedado los dos avisos');
    await shot(pb, 's33-02-ha-leido');

    // 7. Y al retirarla, el aviso se va: no puede seguir diciendo algo que
    //    ya no es verdad.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa
      .locator('button[aria-label="Yo también lo leí"]')
      .locator('visible=true')
      .first()
      .click();
    await pa.waitForTimeout(3000);
    avisos = await avisosDeBob(pb);
    const limpio = !/también ha leído|también le encanta|ha reaccionado/.test(avisos);
    console.log(`7. al quitar la reacción el aviso desaparece: ${limpio}`);
    if (!limpio) throw new Error(`El aviso sigue ahí: ${avisos.slice(0, 200)}`);
    await shot(pb, 's33-03-sin-aviso');

    console.log('\nOK: el aviso dice qué reacción fue, cambia con ella y se va al retirarla.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pb) await shot(pb, 'ERROR33-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
