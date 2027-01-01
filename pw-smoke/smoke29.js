// "Lo he leído" desde Actividad: lleva al formulario de siempre, guarda la
// lectura con valoración y nota, y avisa a quien publicó el evento. Y de paso,
// que la pestaña se llame Notificaciones y que el manifest esté servido.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { seguirA } = require('./seguir-a');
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

    // 7. Y el formulario de siempre sigue ahi, en "Añadir valoración y
    //    reseña": desde §4.23 "Lo he leído" guarda DE UN TOQUE y ya no abre
    //    seis campos, que era el paso que la mitad de la beta no daba. Lo que
    //    no se ha perdido es el formulario, ni el evento colgado de la URL,
    //    que es lo que permite avisar a quien lo publicó (§4.15).
    await modal.locator('a:has-text("Añadir valoración y reseña")').first().click();
    await pa.waitForURL(/\/libros\/[0-9a-f-]+\/leido\?/, { timeout: 20000 });
    const query = new URL(pa.url()).search;
    console.log(`7. abre el formulario de leído: ${query}`);
    if (!/[?&]de=/.test(query) || !/[&?]ev=/.test(query)) {
      throw new Error(`El formulario pierde el evento de origen: ${query}`);
    }

    // 8. Están los campos de siempre: valoración, reseña, nota y visibilidad.
    await pa.waitForSelector('textarea[name="review"]', { timeout: 20000 });
    const campos = {
      valoracion: await pa.locator('input[name="rating"]').count(),
      resena: await pa.locator('textarea[name="review"]').count(),
      nota: await pa.locator('textarea[name="personal_note"]').count(),
      visibilidad: await pa.locator('input[name="visibility"]').count(),
    };
    console.log(`8. el formulario completo: ${JSON.stringify(campos)}`);
    if (!campos.valoracion || !campos.resena || !campos.nota || !campos.visibilidad) {
      throw new Error('Falta algún campo del formulario de leído');
    }
    await shot(pa, 's29-02-formulario-leido');

    // 9. Ana rellena valoración y nota, y guarda.
    // Las medias estrellas son radios `rating_estrellas`; `rating` es el
    // campo oculto que viaja al servidor.
    await pa.locator('input[name="rating_estrellas"][value="4"]').first().check({ force: true });
    await pa.fill('textarea[name="review"]', 'Me lo recomendó un contacto.');
    await pa.fill('textarea[name="personal_note"]', 'Lo leí en dos tardes.');
    await pa.locator('button:has-text("Guardar lectura")').locator('visible=true').first().click();
    await pa.waitForURL((u) => !u.pathname.endsWith('/leido'), { timeout: 25000 });
    if (pa.url().includes('/compartir')) {
      console.log('9. pasa por la pantalla de compartir, como cualquier alta');
      await pa.locator('button:has-text("No")').locator('visible=true').first().click();
      await pa.waitForTimeout(2500);
    }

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
    await pa.locator('dialog[open] a:has-text("Ver ficha completa")').first().click();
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
