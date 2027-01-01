// Registro (minusculas, nombre ocupado), biblioteca de quien sigues,
// quitar un libro y compartir actividad por defecto.
//
// OJO CON EL ALTA (§9). Los pasos 1-4 usan EL FORMULARIO de /registro a
// proposito, porque es justo lo que prueban, y no mandan ni un correo: los
// dos casos terminan en error de validacion, asi que no llegan a crear
// ninguna cuenta. Las altas de verdad van por clave de servicio.
//
// La migracion al alta por clave de servicio (29-12-2026) se llevo por
// delante estos cuatro pasos y dejo el script llamando a un `p2` que ya nadie
// creaba: fallaba con "Database error creating new user", que no apunta a la
// causa ni de lejos. Se reconstruyen.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { seguirA } = require('./seguir-a');
const { pulsarEnLibro, cerrarModal } = require('./accion-de-libro');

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

  let p, p2;
  try {
    p = await ctx();
    await registrar(p, ana);
    console.log('1. Ana registrada');

    // 2. El formulario pasa las mayusculas a minuscula SEGUN SE TECLEA.
    // Antes el `pattern` del <input> las rechazaba con un mensaje del
    // navegador, que no se puede traducir ni explicar (§12, 14-12-2026).
    p2 = await ctx();
    await p2.goto(`${BASE}/registro`, { waitUntil: 'networkidle' });
    await p2.fill('#username', 'ANA_Mayus');
    const enMinusculas = await p2.inputValue('#username');
    console.log(`2. las mayusculas se pasan a minuscula: ${enMinusculas === 'ana_mayus'}`);
    if (enMinusculas !== 'ana_mayus') throw new Error('No pasa el nombre a minusculas');

    // 3. El texto de ayuda no exige las tres cosas a la vez.
    const ayuda = await p2.locator('main').first().innerText();
    console.log(`3. texto de ayuda: ${ayuda.includes('Puedes usar letras, números o')}`);

    // 4. Un nombre ocupado se dice tal cual, no con un error generico. Se
    // comprueba ANTES del alta con el cliente admin, asi que esto no crea
    // ninguna cuenta y no manda ningun correo (§9).
    await p2.fill('#username', ana);
    await p2.fill('#email', `${bob}@gmail.com`);
    await p2.fill('#password', 'ClaveSegura123');
    await p2.locator('form:has(#password) button[type="submit"]').click();
    await p2.waitForTimeout(4000);
    const todas = await p2.locator('[role="alert"]').allInnerTexts();
    const alerta = todas.find((t) => t.trim()) ?? '';
    console.log(`4. error: "${alerta.trim()}"`);
    console.log(`   email conservado: ${(await p2.inputValue('#email')) === `${bob}@gmail.com`}`);
    console.log(`   contraseña conservada: ${(await p2.inputValue('#password')) === 'ClaveSegura123'}`);
    await shot(p2, 's21-01-usuario-ocupado');
    if (!alerta.includes('Ya hay un usuario con ese nombre')) {
      throw new Error('El error de nombre ocupado no es el especifico');
    }

    // 5. Bob entra con otro nombre, ya por clave de servicio.
    await registrar(p2, bob);
    console.log('5. Bob registrado con otro nombre');

    // 6. Ana anade un libro y Bob la sigue. Desde el 01-01-2027 (§4.24) un
    // perfil nace PUBLICO, asi que el seguimiento se acepta al insertar y no
    // hay nada que aceptar: antes habia que ir a la ficha a pulsar "Aceptar".
    const urlLibro = await anadirDesdeBuscar(p, BASE, 'Patria Aramburu', 'pendiente');
    console.log('6. Ana tiene un libro');
    await seguirA(p2, BASE, ana);
    console.log('   y Bob la sigue');

    // 7. Bob ve su biblioteca: portada, autor y sin el ano.
    await p2.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(2500);
    const perfil = await p2.locator('main').first().innerText();
    console.log(`7. muestra el autor: ${perfil.includes('Fernando Aramburu')}`);
    console.log(`   sin el año: ${!perfil.includes('2016')}`);
    const conImagen = await p2.locator('main img').count();
    const conMarcador = await p2.locator('main svg').count();
    console.log(`   hay portada o marcador: ${conImagen + conMarcador > 0}`);
    await shot(p2, 's21-02-biblioteca-contacto');
    if (!perfil.includes('Patria')) throw new Error('El libro no sale en la estanteria ajena');

    // 8. Bob se lo apunta. Desde el 28-12-2026 ese boton vive DENTRO del modal
    // del libro (§12), no colgando de la tarjeta.
    await pulsarEnLibro(p2, p2.locator('main'), 'Me lo apunto', { titulo: 'Patria' });
    await p2.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    // Se ESPERA a que salga, no se lee el texto una sola vez: la accion
    // revalida la ruta y un `waitForTimeout` fijo llegaba antes que ella, asi
    // que el libro estaba guardado y la prueba decia que no.
    const enLista = p2.locator('main').getByText('Patria').first();
    await enLista.waitFor({ timeout: 20000 }).catch(() => {});
    const enSuBiblioteca = await enLista.isVisible();
    console.log(`8. en la biblioteca de Bob: ${enSuBiblioteca}`);
    if (!enSuBiblioteca) throw new Error('El libro no entro en la biblioteca de Bob');

    // 9. Y ya no se le ofrece anadirlo otra vez: el modal lo dice.
    await p2.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(2500);
    await pulsarEnLibro(p2, p2.locator('main'), 'Ver ficha completa', { titulo: 'Patria' })
      .catch(() => {});
    const modal = await p2.locator('dialog[open]').count();
    const sigueOfreciendo = modal
      ? await p2.locator('dialog[open] button:has-text("Me lo apunto")').count()
      : 0;
    console.log(`9. ya no ofrece añadirlo: ${sigueOfreciendo === 0}`);
    await cerrarModal(p2);
    if (sigueOfreciendo) throw new Error('Sigue ofreciendo anadir un libro que ya tiene');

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

    console.log('\nOK: registro, biblioteca de quien sigues, quitar libro y compartir por defecto.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (p2) await shot(p2, 'ERROR21-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
