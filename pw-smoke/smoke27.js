// Notificaciones: solicitud, aceptación, reacción y "me lo apunto".

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `not_a_${rand}`;
const bob = `not_b_${rand}`;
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
  const avisos = async (page) => {
    await page.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    return page.locator('main').first().innerText();
  };

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    // 2. Sin nada, la pestaña existe y está vacía.
    const vacio = await avisos(pa);
    console.log(`2. la pestaña existe y está vacía: ${vacio.includes('Aquí te avisamos')}`);
    await shot(pa, 's27-01-avisos-vacio');
    if (!vacio.includes('Aquí te avisamos')) throw new Error('No está la pestaña de avisos');

    // 3. Ana invita a Bob: a Bob le llega el aviso de la solicitud.
    await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const deBob = await avisos(pb);
    console.log(`3. a Bob le avisa la solicitud: ${deBob.includes('solicitud de contacto')}`);
    console.log(`   con el nombre de quien la manda: ${deBob.includes(ana)}`);
    await shot(pb, 's27-02-solicitud');
    if (!deBob.includes('solicitud de contacto')) throw new Error('No avisa de la solicitud');

    // 4. Bob acepta: a Ana le avisa la aceptación.
    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await pb.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pb.waitForTimeout(2500);
    const deAna = await avisos(pa);
    console.log(`4. a Ana le avisa que la han aceptado: ${deAna.includes('aceptado tu solicitud')}`);
    if (!deAna.includes('aceptado tu solicitud')) throw new Error('No avisa de la aceptación');

    // 5. Bob comparte un alta; Ana reacciona: a Bob le avisa.
    await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa.locator('button[aria-label="Me gusta"]').locator('visible=true').first().click();
    await pa.waitForTimeout(2500);
    const trasReaccion = await avisos(pb);
    // Desde el 15-12-2026 el aviso dice QUÉ reacción fue, no "ha reaccionado".
    console.log(`5. a Bob le avisa la reacción: ${trasReaccion.includes('también le gusta')}`);
    await shot(pb, 's27-03-reaccion');
    if (!trasReaccion.includes('también le gusta')) throw new Error('No avisa de la reacción');

    // 6. Ana se apunta el libro desde el feed: a Bob le avisa.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForSelector('button:has-text("Me lo apunto")', { timeout: 20000 });
    await pa.locator('button:has-text("Me lo apunto")').locator('visible=true').first().click();
    // Desde el 17-12-2026 "Me lo apunto" NO te saca de Actividad: vuelve
    // aquí, al ancla de la tarjeta. Antes mandaba a la ficha del libro.
    //
    // Y por eso NO vale `waitForURL(/\/actividad/)`: ya estamos en esa URL,
    // así que volvería al instante sin esperar a la acción. Se espera al
    // efecto: el botón desaparece cuando el libro ya es tuyo.
    await pa
      .locator('button:has-text("Me lo apunto")')
      .first()
      .waitFor({ state: 'detached', timeout: 25000 });
    const trasApuntar = await avisos(pb);
    console.log(`6. a Bob le avisa que se lo han apuntado: ${trasApuntar.includes('apuntado')}`);
    await shot(pb, 's27-04-apuntado');
    if (!trasApuntar.includes('apuntado')) throw new Error('No avisa de "me lo apunto"');

    // 7. Al volver a entrar ya no salen como nuevas.
    const sinLeer1 = await pb.locator('[aria-label="Sin leer"]').count();
    await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const sinLeer2 = await pb.locator('[aria-label="Sin leer"]').count();
    console.log(`7. se marcan como leídas: ${sinLeer1} → ${sinLeer2}`);
    if (sinLeer2 !== 0) throw new Error('No se marcan como leídas');

    // 8. Nadie ve las notificaciones de otro.
    const deAnaFinal = await avisos(pa);
    console.log(`8. Ana no ve las de Bob: ${!deAnaFinal.includes('apuntado')}`);
    if (deAnaFinal.includes('se ha apuntado')) throw new Error('Ana ve notificaciones de Bob');

    console.log('\nOK: avisos de solicitud, aceptación, reacción y "me lo apunto".');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR27-ana');
    if (pb) await shot(pb, 'ERROR27-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
