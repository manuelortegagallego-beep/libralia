require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `vis_${rand}`;

// Lee qué chip del toggle está marcado.
async function nivel(page, name) {
  const marcado = page.locator(`input[name="${name}"]:checked`);
  if (!(await marcado.count())) return '(sin toggle)';
  return marcado.getAttribute('value');
}

// Pulsa la etiqueta del chip (el radio es sr-only).
async function elegir(page, name, valor) {
  await page.locator(`label:has(input[name="${name}"][value="${valor}"])`).first().click();
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });

    // --- A) perfil: visibilidad por defecto -------------------------------
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    console.log('A1 perfil, valor inicial (debe ser contacts):', await nivel(page, 'default_visibility'));
    await elegir(page, 'default_visibility', 'private');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForTimeout(2500);
    console.log('A2 tras guardar, SIN recargar:', await nivel(page, 'default_visibility'));
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    console.log('A3 tras recargar:', await nivel(page, 'default_visibility'));
    // Y de vuelta a contactos, para seguir probando.
    await elegir(page, 'default_visibility', 'contacts');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForTimeout(2500);
    console.log('A4 vuelta a contactos, sin recargar:', await nivel(page, 'default_visibility'));

    // --- B) libro: visibilidad del libro ----------------------------------
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', `Libro visibilidad ${rand}`);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 20000 });
    const ficha = page.url().replace(/\/leido$/, '');
    await page.waitForSelector('input[name="visibility"]', { timeout: 15000 });
    console.log('B0 lectura nueva, nivel ofrecido:', await nivel(page, 'visibility'));
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForTimeout(3000);

    await page.goto(ficha, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    console.log(
      'B1 la ficha ya no enseña "Quién ve este libro":',
      (await page.locator('text=Quién ve este libro').count()) === 0
    );
    const reseña = page.locator('form:has(legend:has-text("Quién ve tu reseña"))');
    console.log('B2 reseña, valor inicial (debe ser contacts):', await nivel(reseña, 'visibility'));
    await elegir(reseña, 'visibility', 'private');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForTimeout(3000);
    console.log('B3 tras guardar, SIN recargar:', await nivel(reseña, 'visibility'));
    await page.goto(ficha, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    console.log('B4 tras recargar:', await nivel(reseña, 'visibility'));

    // --- C) lista ----------------------------------------------------------
    await page.goto(`${BASE}/listas`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const abrirNueva = page.locator('summary:has-text("Nueva lista")');
    if (await abrirNueva.count()) {
      await abrirNueva.click();
      await page.waitForTimeout(400);
      console.log('C0 lista nueva, valor inicial (debe ser contacts):', await nivel(page, 'visibility'));
      await page.fill('#name', `Lista ${rand}`);
      await elegir(page, 'visibility', 'private');
      await page.click('button:has-text("Crear lista")');
      await page.waitForTimeout(3000);
      // crearLista redirige ya a la ficha de la lista; si no, se entra a mano.
      if (!/\/listas\/[0-9a-f-]+$/.test(page.url())) {
        const enlace = page.locator('a[href^="/listas/"]').first();
        if (await enlace.count()) {
          await enlace.click();
          await page.waitForTimeout(1800);
        }
      }
      {
        const det = page.locator('summary:has-text("Editar lista")');
        if (await det.count()) {
          await det.first().click();
          await page.waitForTimeout(500);
          const editar = page
            .locator('details:has(summary:has-text("Editar lista"))')
            .first();
          console.log('C1 lista guardada como privada:', await nivel(editar, 'visibility'));
          await elegir(editar, 'visibility', 'contacts');
          await editar.locator('button:has-text("Guardar")').click();
          await page.waitForTimeout(3000);
          console.log('C2 tras guardar, SIN recargar:', await nivel(editar, 'visibility'));
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForTimeout(1200);
          await page.locator('summary:has-text("Editar lista")').first().click();
          await page.waitForTimeout(400);
          console.log(
            'C3 lista, tras recargar:',
            await nivel(
              page.locator('details:has(summary:has-text("Editar lista"))').first(),
              'visibility'
            )
          );
        } else {
          console.log('C: no hay "Editar lista"');
        }
      }
    } else {
      console.log('C: no hay "+ Nueva lista"');
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
