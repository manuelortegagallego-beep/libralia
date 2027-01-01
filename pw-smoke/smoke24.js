// Reacciones al feed: reaccionar, ver el nombre de quien reacciona, que el
// autor lo vea en su ficha, "Me lo apunto", y que un desconocido no pueda.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `rea_a_${rand}`;
const bob = `rea_b_${rand}`;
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

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    // 2. Bob añade un libro y dice que sí a compartirlo.
    const urlLibro = await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    console.log('2. Bob comparte un alta');

    // 3. Se hacen contactos: Ana usa el enlace de invitación y Bob acepta.
    await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await pb.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pb.waitForTimeout(2500);
    console.log('3. son contactos');

    // 4. Ana ve el evento en su feed, con los botones de reacción.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    const botones = pa.locator('button[aria-label="Me gusta"]').locator('visible=true');
    console.log(`4. hay botones de reacción: ${(await botones.count()) > 0}`);
    await shot(pa, 's24-01-feed-con-reacciones');
    if ((await botones.count()) === 0) throw new Error('No hay botones de reacción en el feed');

    // 5. Ana reacciona: aparece ella misma al instante.
    await botones.first().click();
    await pa.waitForTimeout(2500);
    const tras = await pa.locator('main').first().innerText();
    console.log(`5. se pinta su reacción: ${tras.includes('Tú')}`);
    await shot(pa, 's24-02-reaccion-puesta');
    if (!tras.includes('Tú')) throw new Error('La reacción no se refleja en la tarjeta');

    // 6. Y sigue ahí al recargar: se ha guardado de verdad.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    const recargado = await pa.locator('main').first().innerText();
    const marcado = await pa
      .locator('button[aria-label="Me gusta"][aria-pressed="true"]')
      .locator('visible=true')
      .count();
    console.log(`6. sobrevive a la recarga: ${recargado.includes('Tú')} (botón marcado: ${marcado > 0})`);
    if (!recargado.includes('Tú') || marcado === 0) {
      throw new Error('La reacción no se ha guardado');
    }

    // 7. Bob ve el NOMBRE de Ana en la ficha de su libro.
    await pb.goto(urlLibro, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const ficha = await pb.locator('main').first().innerText();
    console.log(`7. Bob ve quién ha reaccionado: ${ficha.includes('Reacciones de tus contactos')}`);
    console.log(`   y con nombre: ${ficha.includes(ana)}`);
    await shot(pb, 's24-03-ficha-con-reacciones');
    if (!ficha.includes(ana)) throw new Error('El autor no ve el nombre de quien ha reaccionado');

    // 8. Pulsar el mismo botón otra vez la quita.
    await pa.locator('button[aria-label="Me gusta"]').locator('visible=true').first().click();
    await pa.waitForTimeout(2500);
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    const quitada = await pa.locator('main').first().innerText();
    console.log(`8. se puede quitar: ${!quitada.includes('Tú')}`);
    if (quitada.includes('Tú')) throw new Error('No se puede quitar la reacción');

    // 9. "Me lo apunto" añade el libro a la biblioteca de Ana.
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
    await pa.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const biblio = await pa.locator('main').first().innerText();
    console.log(`9. "Me lo apunto" lo añade: ${biblio.includes('Patria')}`);
    await shot(pa, 's24-04-me-lo-apunto');
    if (!biblio.includes('Patria')) throw new Error('"Me lo apunto" no añade el libro');

    // 10. Y ya no se ofrece sobre un libro que ya tienes.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    const sinBoton = await pa
      .locator('button:has-text("Me lo apunto")')
      .locator('visible=true')
      .count();
    console.log(`10. ya no lo ofrece: ${sinBoton === 0}`);
    if (sinBoton !== 0) throw new Error('Sigue ofreciendo apuntar un libro que ya tiene');

    // 11. Una desconocida no ve el evento ni puede reaccionar.
    const pc = await ctx();
    await registrar(pc, `rea_c_${rand}`);
    await pc.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pc.waitForTimeout(2500);
    const ajena = await pc.locator('main').first().innerText();
    console.log(`11. una desconocida no ve el evento: ${!ajena.includes('Patria')}`);
    if (ajena.includes('Patria')) throw new Error('Una desconocida ve la actividad de Bob');

    console.log('\nOK: reacciones con nombre, "Me lo apunto" y nada para quien no es contacto.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR24-ana');
    if (pb) await shot(pb, 'ERROR24-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
