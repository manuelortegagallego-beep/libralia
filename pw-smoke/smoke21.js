// Registro (minúsculas, nombre ocupado), quitar libro y biblioteca de contacto.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `reg_a_${rand}`;
const bob = `reg_b_${rand}`;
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
    const p = `${DIR}/${n}.png`;
    await page.screenshot({ path: p, fullPage: true });
    shots.push(p);
  };
  const registrar = async (page, u, clave = 'ClaveSegura123') => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: clave });
  };

  try {
    const p = await ctx();

    // 1. El texto de ayuda nuevo.
    await altaDeCuenta(p, BASE, { username: 'ANA_Mayus', email: `${bob}@gmail.com`, password: 'ClaveSegura123' });
    await p2.waitForTimeout(4000);
    const todas = await p2.locator('[role="alert"]').allInnerTexts();
    console.log('   alertas encontradas:', JSON.stringify(todas));
    const alerta = todas.find((t) => t.trim()) ?? '';
    console.log(`4. error: "${alerta.trim()}"`);
    console.log(`   email conservado: ${(await p2.inputValue('#email')) === `${bob}@gmail.com`}`);
    console.log(`   contraseña conservada: ${(await p2.inputValue('#password')) === 'ClaveSegura123'}`);
    if (!alerta.includes('Ya hay un usuario con ese nombre')) {
      throw new Error('El error de nombre ocupado no es el específico');
    }
    await shot(p2, 's21-01-usuario-ocupado');

    // 5. Bob se registra con otro nombre y se hace contacto de Ana.
    await p2.fill('#username', bob);
    await Promise.all([
      p2.waitForURL(BASE + '/', { timeout: 20000 }),
      p2.click('button[type="submit"]'),
    ]);
    console.log('5. Bob registrado tras corregir el nombre');

    // 6. Ana añade un libro y se hacen contactos.
    const urlLibro = await anadirDesdeBuscar(p, BASE, 'Patria Aramburu', 'pendiente');
    console.log('6. Ana tiene un libro');

    await p2.goto(`${BASE}/i/${ana}`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(2000);
    // La solicitud se acepta desde la ficha de quien la envía, no desde la lista.
    await p.goto(`${BASE}/perfil/${bob}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await p.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await p.waitForTimeout(2500);
    console.log('   y son contactos');

    // 7. Bob ve la biblioteca de Ana: portada, autor, sin año, con "Añadir".
    await p2.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(2500);
    const perfil = await p2.locator('main').first().innerText();
    console.log(`7. muestra el autor: ${perfil.includes('Fernando Aramburu')}`);
    console.log(`   sin el año: ${!perfil.includes('2016')}`);
    const conImagen = await p2.locator('main img').count();
    const conMarcador = await p2.locator('main svg').count();
    console.log(`   hay portada o marcador: ${conImagen + conMarcador > 0}`);
    // El botón de la estantería ajena se llama "Me lo apunto" desde el
    // 17-12-2026 (antes "+ Añadir"), y a su lado hay un "Lo he leído".
    const botones = await p2.locator('form button:has-text("Me lo apunto")').count();
    console.log(`   botón de añadir: ${botones > 0}`);
    await shot(p2, 's21-02-biblioteca-contacto');
    if (botones === 0) throw new Error('No hay botón de añadir en la biblioteca del contacto');

    // 8. Bob lo añade: entra en su biblioteca.
    await p2.locator('form button:has-text("Me lo apunto")').first().click();
    // Vuelve a la estantería del contacto, no a la ficha del libro: ese es
    // justo el cambio del 17-12-2026.
    await p2.waitForURL(new RegExp(`/perfil/${ana}`), { timeout: 20000 });
    await p2.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(2000);
    console.log(`8. en la biblioteca de Bob: ${(await p2.locator('main').first().innerText()).includes('Patria')}`);

    // 9. Y ya no se le ofrece añadirlo otra vez.
    await p2.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(2500);
    console.log(
      `9. ya no ofrece añadirlo: ${(await p2.locator('form button:has-text("Me lo apunto")').count()) === 0}`
    );

    // 10. Quitar el libro de la biblioteca.
    await p2.goto(urlLibro, { waitUntil: 'networkidle' });
    await p2.waitForSelector('summary:has-text("Quitar de mi biblioteca")', { timeout: 20000 });
    await p2.locator('summary:has-text("Quitar de mi biblioteca")').locator('visible=true').first().click();
    await p2.waitForTimeout(600);
    await shot(p2, 's21-03-quitar-libro');
    await p2.locator('button:has-text("Sí, quitarlo")').locator('visible=true').first().click();
    await p2.waitForURL(/\/biblioteca/, { timeout: 20000 });
    await p2.waitForTimeout(2000);
    const tras = await p2.locator('main').first().innerText();
    console.log(`10. quitado de la biblioteca: ${!tras.includes('Patria')}`);
    if (tras.includes('Patria')) throw new Error('El libro sigue en la biblioteca tras quitarlo');

    // 11. Compartir actividad viene activado en una cuenta nueva.
    const p3 = await ctx();
    const carol = `reg_c_${rand}`;
    await registrar(p3, carol);
    await p3.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await p3.waitForSelector('input[name="share_activity"]', { timeout: 20000 });
    const marcado = await p3
      .locator('input[name="share_activity"]')
      .locator('visible=true')
      .first()
      .isChecked();
    console.log(`11. compartir actividad activado por defecto: ${marcado}`);
    if (!marcado) throw new Error('share_activity no viene activado en una cuenta nueva');

    console.log('\nOK: registro, biblioteca de contacto, quitar libro y compartir por defecto.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
