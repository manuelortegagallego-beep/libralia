// Monta dos cuentas que son contactos: Bob comparte actividad y lee cosas,
// Alice es la que mira su portada. Así salen las tres secciones nuevas.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 7);
const aliceU = `ini_a_${rand}`;
const bobU = `ini_b_${rand}`;
const shots = [];

(async () => {
  const browser = await chromium.launch();
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const alice = await ctxA.newPage();
  const bob = await ctxB.newPage();
  const errores = [];
  for (const p of [alice, bob]) {
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 160)));
  }

  const shot = async (page, nombre) => {
    const ruta = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${nombre}.png`;
    await page.screenshot({ path: ruta, fullPage: true });
    shots.push(ruta);
  };

  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };

  // Tras un alta o una lectura, la app puede preguntar si se comparte en el
  // feed. Se contesta que sí para que haya actividad que enseñar.
  const pasarCompartir = async (page, compartir = true) => {
    if (!/\/compartir/.test(page.url())) return;
    await page.click(compartir ? 'button:has-text("Sí, compartir")' : 'button:has-text("No, gracias")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 20000 });
  };

  const anadirLeido = async (page, titulo, estrellas, resena) => {
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 20000 });
    if (estrellas) await page.click(`label:has-text("${estrellas} de 5 estrellas")`);
    if (resena) await page.fill('#review', resena);
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir.*)?$/, { timeout: 20000 });
    await pasarCompartir(page);
  };

  try {
    await registrar(alice, aliceU);
    await registrar(bob, bobU);

    // Bob comparte su actividad y añade tres cosas.
    await bob.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await bob.check('input[name="share_activity"]');
    await bob.click('button:has-text("Guardar cambios")');
    await bob.waitForSelector('text=Perfil guardado.', { timeout: 15000 });
    await anadirLeido(bob, `Bosque de Bob ${rand}`, '4,5', 'Me ha encantado de principio a fin.');
    await bob.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await bob.fill('#original_title', `Pendiente de Bob ${rand}`);
    await bob.check('input[name="estado"][value="lo_quiero"]');
    await bob.click('button[type="submit"]');
    await bob.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir.*)?$/, { timeout: 20000 });
    await pasarCompartir(bob);

    // Alice y Bob se hacen contactos.
    await alice.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await alice.fill('#username', bobU);
    await alice.click('button:has-text("Buscar")');
    await alice.waitForSelector('button:has-text("Enviar solicitud")', { timeout: 15000 });
    await alice.click('button:has-text("Enviar solicitud")');
    await alice.waitForTimeout(2500);
    // Se acepta desde la ficha de quien la envía, no desde la lista.
    await bob.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await bob.waitForSelector('text=Solicitudes recibidas', { timeout: 15000 });
    await bob.click(`a:has-text("${aliceU}")`);
    await bob.waitForSelector('text=Te ha enviado una solicitud', { timeout: 15000 });
    await bob.click('button:has-text("Aceptar")');
    await bob.waitForTimeout(2500);

    // Alice: dos leídos y dos leyendo.
    await anadirLeido(alice, `Primera lectura ${rand}`, '5,0', null);
    await anadirLeido(alice, `Segunda lectura ${rand}`, '3,5', null);
    for (const t of [`Leyendo uno ${rand}`, `Leyendo dos ${rand}`]) {
      await alice.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
      await alice.fill('#original_title', t);
      await alice.check('input[name="estado"][value="pendiente"]');
      await alice.click('button[type="submit"]');
      await alice.waitForURL(/\/libros\/[0-9a-f-]+(\/compartir.*)?$/, { timeout: 20000 });
      await pasarCompartir(alice, false);
      await alice.click('button:has-text("Leyendo")');
      await alice.waitForTimeout(2000);
      await pasarCompartir(alice, false);
    }

    await alice.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await alice.waitForTimeout(2500);
    const texto = await alice.locator('main').first().innerText();
    console.log('--- portada de Alice ---');
    console.log(texto);
    await shot(alice, 'in-01-inicio-completo');

    // Y una cuenta recién hecha, sin nada: las secciones deben desaparecer.
    const nueva = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await registrar(nueva, `ini_c_${rand}`);
    await nueva.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await nueva.waitForTimeout(2000);
    console.log('\n--- portada vacía ---');
    console.log(await nueva.locator('main').first().innerText());
    await shot(nueva, 'in-02-inicio-vacio');

    console.log('\nscreenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot(alice, 'in-ERROR');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
