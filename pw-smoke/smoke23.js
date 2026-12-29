// Fecha de fin de lectura opcional: se marca como leído sin fecha y luego se
// puede añadir (y volver a quitar) desde la ficha.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const user = `fec_${rand}`;
const shots = [];
const errores = [];
const hoy = new Date().toISOString().slice(0, 10);

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
  p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
  const shot = async (n) => {
    const r = `${DIR}/${n}.png`;
    await p.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };

  try {
    // 1. Cuenta nueva, sin pantalla de compartir de por medio.
    await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
    await apagarCompartir(p, BASE);
    console.log('1. cuenta creada');

    // 2. Un libro en la biblioteca.
    const urlLibro = await anadirDesdeBuscar(p, BASE, 'Patria Aramburu', 'pendiente');
    console.log('2. libro añadido');

    // 3. El formulario de "leído" no pide la fecha de entrada.
    await p.goto(`${urlLibro}/leido`, { waitUntil: 'networkidle' });
    await p.waitForSelector('text=Sé cuándo lo terminé', { timeout: 20000 });
    const campoAlPrincipio = await p.locator('#finished_on').count();
    const texto = await p.locator('main').first().innerText();
    console.log(`3. sin campo de fecha al abrir: ${campoAlPrincipio === 0}`);
    console.log(`   lo avisa: ${texto.includes('Se guardará sin fecha')}`);
    await shot('s23-01-leido-sin-fecha');
    if (campoAlPrincipio !== 0) throw new Error('El campo de fecha sale sin pedirlo');

    // 4. El interruptor lo enseña, con hoy puesto y sin poder ir al futuro.
    await p.locator('input[type="checkbox"]').locator('visible=true').first().check();
    await p.waitForSelector('#finished_on', { timeout: 10000 });
    console.log(`4. el interruptor enseña el campo: ${(await p.inputValue('#finished_on')) === hoy}`);
    console.log(`   no deja fechas futuras: ${(await p.getAttribute('#finished_on', 'max')) === hoy}`);
    await p.locator('input[type="checkbox"]').locator('visible=true').first().uncheck();

    // 5. Se guarda sin fecha.
    await p.locator('button[type="submit"]').locator('visible=true').first().click();
    await p.waitForURL(/\/libros\/[0-9a-f-]+(\?|$)/, { timeout: 25000 });
    await p.goto(urlLibro, { waitUntil: 'networkidle' });
    await p.waitForSelector('label:has-text("Sé cuándo lo terminé")', { timeout: 20000 });
    const ficha = await p.locator('main').first().innerText();
    console.log(`5. guardado como leído: ${ficha.includes('Terminado') || ficha.includes('Leído')}`);
    console.log(`   y sin fecha: ${!ficha.includes(hoy)}`);
    await shot('s23-02-ficha-sin-fecha');
    if (ficha.includes(hoy)) throw new Error('Ha guardado una fecha que nadie puso');

    // 6. Desde la ficha se puede añadir la fecha después.
    const casilla = p.locator('label:has-text("Sé cuándo lo terminé") input').locator('visible=true').first();
    await casilla.waitFor({ timeout: 20000 });
    console.log(`6. el interruptor sale apagado: ${!(await casilla.isChecked())}`);
    await casilla.check();
    await p.waitForSelector('#finished_on', { timeout: 10000 });
    await p.fill('#finished_on', '2026-12-01');
    await p.locator('button:has-text("Guardar cambios")').locator('visible=true').first().click();
    await p.waitForTimeout(2500);
    await p.goto(urlLibro, { waitUntil: 'networkidle' });
    await p.waitForSelector('label:has-text("Sé cuándo lo terminé")', { timeout: 20000 });
    const conFecha = await p.locator('main').first().innerText();
    console.log(`7. la fecha se ha guardado: ${conFecha.includes('2026-12-01')}`);
    await shot('s23-03-ficha-con-fecha');
    if (!conFecha.includes('2026-12-01')) throw new Error('No ha guardado la fecha añadida desde la ficha');

    // 8. Y se puede quitar otra vez.
    const casilla2 = p.locator('label:has-text("Sé cuándo lo terminé") input').locator('visible=true').first();
    console.log(`8. vuelve marcado al recargar: ${await casilla2.isChecked()}`);
    await casilla2.uncheck();
    await p.locator('button:has-text("Guardar cambios")').locator('visible=true').first().click();
    await p.waitForTimeout(2500);
    await p.goto(urlLibro, { waitUntil: 'networkidle' });
    await p.waitForSelector('label:has-text("Sé cuándo lo terminé")', { timeout: 20000 });
    const sinFecha = await p.locator('main').first().innerText();
    console.log(`9. la fecha se ha quitado: ${!sinFecha.includes('2026-12-01')}`);
    if (sinFecha.includes('2026-12-01')) throw new Error('No se puede quitar la fecha');

    console.log('\nOK: la fecha de fin es opcional y se puede añadir o quitar después.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR23-estado-final');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
