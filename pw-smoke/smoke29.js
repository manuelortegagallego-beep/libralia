// "Lo he leído" desde Actividad: lleva al formulario de siempre, guarda la
// lectura con valoración y nota, y avisa a quien publicó el evento. Y de paso,
// que la pestaña se llame Notificaciones y que el manifest esté servido.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { seguirA } = require('./seguir-a');
const { pulsarEnLibro, cerrarModal } = require('./accion-de-libro');
const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `tam_a_${rand}`;
const bob = `tam_b_${rand}`;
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

    // 2. El manifest se sirve y apunta a iconos que existen de verdad.
    const resp = await pa.request.get(`${BASE}/manifest.webmanifest`);
    const manifest = await resp.json();
    const iconos = await Promise.all(
      manifest.icons.map(async (i) => (await pa.request.get(BASE + i.src)).status())
    );
    console.log(
      `2. manifest servido (${resp.status()}): ${manifest.name}, display ${manifest.display}, ` +
        `${manifest.icons.length} iconos -> ${iconos.join('/')}`
    );
    if (manifest.display !== 'standalone' || iconos.some((s) => s !== 200)) {
      throw new Error(`Manifest o iconos mal: ${JSON.stringify(iconos)}`);
    }
    const apple = await pa.request.get(`${BASE}/icons/apple-touch-icon.png`);
    if (apple.status() !== 200) throw new Error('Falta el icono de iOS');

    // 3. Bob añade un libro y lo comparte.
    await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    console.log('3. Bob comparte un alta');

    // 4. Se hacen contactos.
    // Desde la apertura (§4.24) un perfil nace PUBLICO, asi que seguir se
    // acepta al insertar y NO hay nada que aceptar: el boton que esperaba
    // esta prueba no existe. Se siguen los DOS para conservar el vinculo
    // mutuo que daba por hecho.
    await seguirA(pa, BASE, bob);
    await seguirA(pb, BASE, ana);
    console.log('4. son contactos');

    // 5. La pestaña se llama Notificaciones, no Avisos.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    const pestanas = await pa.locator('main').first().innerText();
    console.log(
      `5. pestaña "Notificaciones": ${pestanas.includes('Notificaciones')} ` +
        `(ya no dice "Avisos": ${!/\bAvisos\b/.test(pestanas)})`
    );
    if (!pestanas.includes('Notificaciones') || /\bAvisos\b/.test(pestanas)) {
      throw new Error('La pestaña sigue llamándose Avisos');
    }
    await shot(pa, 's29-01-actividad-con-boton');

    // 6. Los dos botones ya no cuelgan de la tarjeta: viven DENTRO del modal
    //    del libro (§12, 28-12-2026). Antes se buscaban sueltos en la pantalla.
    const tarjeta = pa.locator('li[id^="ev-"]').first();
    await tarjeta.waitFor({ timeout: 20000 });
    await tarjeta.locator('button').first().click();
    const modal = pa.locator('dialog[open]');
    await modal.waitFor({ state: 'visible', timeout: 20000 });
    const tambien = modal.locator('button:has-text("Lo he leído")');
    const apunto = modal.locator('button:has-text("Me lo apunto")');
    console.log(
      `6. los dos botones están en el modal: Lo he leído=${await tambien.count()}, ` +
        `Me lo apunto=${await apunto.count()}`
    );
    if ((await tambien.count()) === 0) throw new Error('No sale "Lo he leído"');
    if ((await apunto.count()) === 0) throw new Error('No sale "Me lo apunto"');

    // 7. EL MODAL YA NO OFRECE EL FORMULARIO (02-01-2027). "Añadir valoración
    //    y reseña" se retiro: el modal es para decidir, y resenar es trabajo
    //    de la ficha. Esta prueba exigia ese enlace, asi que se reescribe y
    //    pasa a exigir lo contrario y a seguir el camino nuevo.
    if ((await modal.locator('a:has-text("Añadir valoración y reseña")').count()) > 0) {
      throw new Error('El modal sigue ofreciendo el formulario');
    }
    console.log('7. el modal ya no abre el formulario: se resena en la ficha');

    // 8. "Lo he leído" guarda DE UN TOQUE (§4.23) y avisa a quien lo publico
    //    (§4.15), que es lo que de verdad prueba este script.
    // El modal del paso 6 sigue abierto y su `::backdrop` tapa la pagina:
    // hay que cerrarlo antes de volver a pulsar la tarjeta.
    await cerrarModal(pa);
    await pulsarEnLibro(pa, pa.locator('li[id^="ev-"]').first(), 'Lo he leído');
    await pa.waitForTimeout(2000);
    await shot(pa, 's29-02-guardado-de-un-toque');

    // 9. Y la valoracion, la resena y la nota se ponen EN LA FICHA, que es
    //    donde el modal lleva ahora —y donde el pie pasa a decir "Reseña y
    //    valoración" en cuanto el libro es tuyo—.
    await pa.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await pa.locator('main button:has-text("Patria")').first().click();
    await pa.locator('dialog[open]').waitFor({ state: 'visible', timeout: 20000 });
    const pie = await pa.locator('dialog[open] a[href^="/libros/"]').first().innerText();
    if (pie.trim() !== 'Reseña y valoración') {
      throw new Error(`El pie del modal de un libro propio dice "${pie.trim()}"`);
    }
    await pa.locator('dialog[open] a[href^="/libros/"]').first().click();
    await pa.waitForURL(/\/libros\/[^/]+$/, { timeout: 20000 });
    await pa.waitForSelector('textarea[name="review"]', { timeout: 20000 });
    await pa.locator('input[name="rating_estrellas"][value="4"]').first().check({ force: true });
    await pa.fill('textarea[name="review"]', 'Me lo recomendó un contacto.');
    await pa.fill('textarea[name="personal_note"]', 'Lo leí en dos tardes.');
    await pa.locator('button:has-text("Guardar cambios")').first().click();
    await pa.waitForSelector('text=Cambios guardados', { timeout: 25000 });

    // 10. El libro está en sus leídos, con la valoración puesta.
    await pa.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const biblio = await pa.locator('main').first().innerText();
    console.log(`10. aparece en su biblioteca: ${biblio.includes('Patria')}`);
    if (!biblio.includes('Patria')) throw new Error('El libro no está en la biblioteca');
    await shot(pa, 's29-03-biblioteca');

    // 11. Y la lectura guardó valoración y nota personal.
    // Biblioteca es REJILLA CON MODAL desde el 28-12-2026 (§12): la tarjeta
    // ya no es un enlace con el titulo, asi que se abre el modal y se sale
    // por "Ver ficha completa".
    await pa.locator('main button:has-text("Patria")').first().click();
    await pa.locator('dialog[open]').waitFor({ state: 'visible', timeout: 20000 });
    // El pie del modal se llama "Reseña y valoración" cuando el libro ya es
    // tuyo (02-01-2027), asi que se busca por el enlace y no por el texto.
    await pa.locator('dialog[open] a[href^="/libros/"]').first().click();
    await pa.waitForURL(/\/libros\/[^/]+$/, { timeout: 20000 });
    await pa.waitForTimeout(1500);
    const ficha = await pa.locator('main').first().innerText();
    // La nota y la reseña viven en el `value` de sus textarea, que no sale en
    // el texto de la página.
    const guardado = {
      valoracion: /4(,0)?\s*\/\s*5/.test(ficha),
      nota: (await pa.locator('textarea[name="personal_note"]').first().inputValue()).includes(
        'Lo leí en dos tardes'
      ),
      resena: (await pa.locator('textarea[name="review"]').first().inputValue()).includes(
        'Me lo recomendó'
      ),
    };
    console.log(`11. guardó valoración, reseña y nota: ${JSON.stringify(guardado)}`);
    await shot(pa, 's29-04-ficha-con-lectura');
    if (!guardado.valoracion || !guardado.nota || !guardado.resena) {
      throw new Error('No se ha guardado algo de la lectura');
    }

    // 12. Bob recibe el aviso de que le han apuntado el libro.
    await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const avisos = await pb.locator('main').first().innerText();
    const avisado = avisos.includes(ana) && /apunt/i.test(avisos);
    console.log(`12. Bob recibe el aviso: ${avisado}`);
    await shot(pb, 's29-05-aviso-de-bob');
    if (!avisado) throw new Error(`Bob no ha recibido el aviso. Vio: ${avisos.slice(0, 200)}`);

    console.log('\nOK: "Lo he leído" guarda la lectura completa y avisa a quien la publicó.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR29-ana');
    if (pb) await shot(pb, 'ERROR29-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
