require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `rd3_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const shots = [];
  let fichaUrl = null;

  async function shot(name, full) {
    const path = `${DIR}/${name}.png`;
    await page.screenshot({ path, fullPage: Boolean(full) });
    shots.push(path);
  }

  async function cuerpo() {
    return page.locator('body').innerText();
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });

    await page.goto(
      `${BASE}/buscar?q=El+infinito+en+un+junco&estado=pendiente&externo=1`,
      { waitUntil: 'networkidle' }
    );
    await page.waitForTimeout(800);
    const anadir = page.locator('button:has-text("Añadir")').first();
    if (!(await anadir.count())) throw new Error('sin resultados externos que añadir');
    await anadir.click();
    await page.waitForTimeout(3500);

    await page.goto(`${BASE}/biblioteca?estado=pendientes`, { waitUntil: 'networkidle' });
    const primerLibro = page.locator('ul li a').first();
    if (!(await primerLibro.count())) throw new Error('la biblioteca está vacía');
    await primerLibro.click();
    await page.waitForTimeout(2000);
    fichaUrl = page.url();
    await shot('fi-01-ficha-sin-lectura', true);

    // --- Leyendo: sale el formulario, pero sin valoración ni reseña ---------
    await page.locator('button:has-text("Leyendo")').first().click();
    await page.waitForTimeout(2500);
    await page.goto(fichaUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    const enLectura = await cuerpo();
    console.log(
      'leyendo · ¿aviso de "al marcarlo como leído"?',
      enLectura.includes('se guardan al marcarlo')
    );
    console.log('leyendo · ¿aparece "Tu valoración"?', enLectura.includes('Tu valoración'));
    console.log('leyendo · ¿aparece "Nota personal"?', enLectura.includes('Nota personal'));
    await shot('fi-02-ficha-leyendo', true);

    await page.click('button:has-text("Guardar cambios")');
    await page.waitForTimeout(2500);
    const trasNota = await cuerpo();
    console.log('leyendo · ¿"Cambios guardados"?', trasNota.includes('Cambios guardados'));
    console.log(
      'leyendo · ¿algún error?',
      /no se han podido|no es posible|no válida|solo se puede valorar/i.test(trasNota)
    );
    await shot('fi-03-visibilidad-guardada', true);

    // --- Abrir el libro al público para ver los tres niveles ---------------
    await page
      .locator('form:has(legend:has-text("Quién ve este libro"))')
      .locator('visible=true')
      .first()
      .locator('label:has(input[name="visibility"][value="private"])')
      .click();
    await page.waitForTimeout(2500);
    await page.goto(fichaUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);

    // --- Leído: el formulario completo --------------------------------------
    await page.locator('a:has-text("Leído")').first().click();
    await page.waitForURL(/\/leido$/, { timeout: 20000 });
    await page.waitForTimeout(800);
    await shot('fi-04a-marcar-leido', true);
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForTimeout(3000);

    await page.goto(fichaUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await shot('fi-04-ficha-leido', true);

    const media = page.locator('label:has-text("4,5 de 5 estrellas")').first();
    if (!(await media.count())) throw new Error('no está la media estrella 4,5');
    await media.click();
    await page.fill('#review', 'Una historia de los libros que te devuelve las ganas de leer.');
    await page.fill('#personal_note', 'Volver al capítulo sobre las bibliotecas.');
    const contactos = page.locator('label:has-text("Solo contactos")').first();
    console.log('¿hay chip "Solo contactos"?', (await contactos.count()) > 0);
    if (await contactos.count()) await contactos.click();
    await page.waitForTimeout(300);
    await shot('fi-05-formulario-relleno', true);

    await page.click('button:has-text("Guardar cambios")');
    await page.waitForTimeout(2500);
    const trasGuardar = await cuerpo();
    console.log('leído · ¿"Cambios guardados"?', trasGuardar.includes('Cambios guardados'));
    console.log(
      'leído · ¿algún error?',
      /no se han podido|no es posible|no válida|solo se puede valorar/i.test(trasGuardar)
    );
    await shot('fi-06-guardado', true);

    await page.goto(fichaUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const tras = await cuerpo();
    console.log('tras recargar · ¿4,5 / 5?', tras.includes('4,5 / 5'));
    console.log('tras recargar · reseña:', await page.inputValue('#review'));
    console.log('tras recargar · nota:', await page.inputValue('#personal_note'));
    const chipActivo = await page
      .locator('fieldset label.bg-\\[\\#EDE7FB\\]')
      .first()
      .innerText();
    console.log('tras recargar · visibilidad elegida:', chipActivo.trim());
    await shot('fi-07-tras-recargar', true);

    console.log('OK: ficha capturada.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR-ficha-estado-final', true);
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
