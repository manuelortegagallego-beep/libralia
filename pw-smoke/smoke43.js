// smoke43: un bloqueo se puede deshacer desde la app.
//
// Hasta el 17-12-2026 no se podía, y el fallo era real: el bloqueo borra el
// contacto y `can_view` tapa el perfil del bloqueado, así que la ficha donde
// vivía el único botón "Desbloquear" dejaba de ser alcanzable. Esto comprueba
// el camino entero: bloquear -> verlo en Contactos -> desbloquear -> ya no
// está. Y de paso que los reportados salen con su motivo.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `blqa_${rand}`;
const aliceEmail = `${aliceUser}@gmail.com`;
const bobUser = `blqb_${rand}`;
const bobEmail = `${bobUser}@gmail.com`;
const password = 'ClaveSegura123';
const motivo = `Motivo de prueba ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
  }

  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 10000 });
  }

  async function login(email) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 15000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  try {
    await registrar(bobUser, bobEmail);
    await logout();
    await registrar(aliceUser, aliceEmail);

    // Primero se siguen, que es el caso real: se bloquea a alguien del
    // circulo. UN PASO desde el 01-01-2027 (CLAUDE.md §4.24): el perfil de
    // Bob nace publico, asi que el seguimiento se acepta al insertarlo y Bob
    // no tiene que entrar a aceptar nada. Esperar al boton ya en "Siguiendo"
    // es esperar al EFECTO y no al reloj, que es lo que aqui hacia falta.
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Seguir")');
    await page.waitForSelector('button:has-text("Siguiendo")', { timeout: 15000 });

    // 1. Reportar va primero porque el bloqueo tapa el perfil del bloqueado
    //    (§4.7) y vuelve a ser la tarjeta mínima, donde no hay "Reportar".
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Reportar")');
    await page.fill('textarea[name="reason"]', motivo);
    await page.click('button:has-text("Enviar reporte")');
    // Desde el 17-12-2026 reportar no redirige: ofrece bloquear también.
    // Aquí no se quiere, que el bloqueo viene en el paso siguiente.
    await page.waitForSelector('text=Reporte enviado', { timeout: 15000 });
    await page.click('button:has-text("No, gracias")');
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Personas reportadas', { timeout: 10000 });
    const textoCont = await page.locator('body').innerText();
    if (!textoCont.includes(motivo)) {
      throw new Error('La lista de reportados no enseña el motivo');
    }
    await shot('43-0-lista-de-reportados');

    // 2. Alice bloquea a Bob desde su perfil.
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Bloquear")');
    // Pide confirmación desde el 17-12-2026.
    await page.click('button:has-text("Sí, bloquear")');
    await page.waitForLoadState('networkidle');
    await shot('43-1-recien-bloqueado');

    // 2. El perfil de Bob ya no se puede abrir: ese es el callejón sin
    //    salida que hacía falta rodear.
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    const textoPerfil = await page.locator('body').innerText();
    const perfilAlcanzable = await page
      .locator('button:has-text("Desbloquear")')
      .count();
    console.log(
      '  (el perfil del bloqueado sigue tapado:',
      perfilAlcanzable === 0,
      '| dice:',
      JSON.stringify(textoPerfil.slice(0, 80)),
      ')'
    );

    // 3. Pero ahora Contactos lo lista, con su nombre.
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Personas bloqueadas', { timeout: 10000 });
    const bloqueadosSec = page
      .locator('div')
      .filter({ hasText: /^Personas bloqueadas/ })
      .last();
    const textoBloq = await bloqueadosSec.innerText();
    if (!textoBloq.includes(bobUser)) {
      throw new Error(
        `Personas bloqueadas no enseña a ${bobUser}. Dice: ${textoBloq.slice(0, 200)}`
      );
    }
    // 3b. Y NO sale a la vez en "Tus contactos" (19-12-2026). Desde que
    //     bloquear dejó de borrar el vínculo, la fila de contacto sigue ahí
    //     para poder recuperarla al desbloquear; si no se filtrara, el
    //     bloqueado saldría en las dos listas, y arriba como "alguien",
    //     porque su perfil no se puede leer.
    const tusContactos = page
      .locator('div')
      .filter({ hasText: /^Tus contactos/ });
    if ((await tusContactos.count()) > 0) {
      const t = await tusContactos.last().innerText();
      if (t.includes(bobUser) || t.includes('alguien')) {
        throw new Error(`El bloqueado sale en "Tus contactos": ${t.slice(0, 200)}`);
      }
    }
    await shot('43-2-lista-de-bloqueados');

    // 4. Y se deshace desde ahí, volviendo a Contactos.
    // Ojo: aquí NO vale `waitForURL('/contactos')`, porque ya estamos en
    // /contactos y volvería al instante, dejándonos leer el DOM de antes.
    // Lo que se espera es que el titular desaparezca.
    await page.click('button:has-text("Desbloquear")');
    await page.waitForSelector('text=Personas bloqueadas', {
      state: 'detached',
      timeout: 15000,
    });
    await shot('43-3-ya-no-hay-bloqueados');

    // 5. El perfil de Bob vuelve a abrirse.
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    const vuelve = await page.locator('body').innerText();
    if (!vuelve.includes(bobUser)) {
      throw new Error('Tras desbloquear, el perfil de Bob sigue sin verse');
    }

    // 5b. LO QUE DE VERDAD CAMBIÓ EL 19-12-2026: al desbloquear siguen
    //     siendo contactos. Antes el bloqueo borraba el vínculo y
    //     desbloquear no lo devolvía, así que la persona desaparecía de
    //     todas partes y había que volver a pedirle contacto y esperar a que
    //     aceptara. Pasó dos veces en la beta.
    //     Sigue valiendo con el modelo de seguir (01-01-2027): el bloqueo
    //     esconde el seguimiento en los dos sentidos y desbloquear lo
    //     devuelve. Lo que se mira es que el boton vuelva a decir
    //     "Siguiendo" — "Eliminar contacto" ya no existe.
    if ((await page.locator('button:has-text("Siguiendo")').count()) === 0) {
      throw new Error('Tras desbloquear, Alice ya no sigue a Bob');
    }
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    const trasDesbloquear = await page.locator('body').innerText();
    if (!trasDesbloquear.includes(bobUser)) {
      throw new Error('Tras desbloquear, Bob no vuelve a "Siguiendo"');
    }
    await shot('43-3b-sigue-siguiendole');

    // 6. El reporte sigue en su lista aunque ya no sean contactos: es el
    //    registro de un acto propio y no depende del vínculo.
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    const alFinal = await page.locator('body').innerText();
    if (!alFinal.includes(motivo)) {
      throw new Error('El reporte desaparece de la lista al dejar de seguirse');
    }
    if (alFinal.includes('Personas bloqueadas')) {
      throw new Error('Vuelve a salir "Personas bloqueadas" sin ninguno');
    }
    await shot('43-4-reporte-sigue-sin-ser-contactos');

    console.log('OK: un bloqueo se ve y se deshace desde Contactos, y los reportes se leen.');
    console.log('alice:', aliceUser, '| bob:', bobUser);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR43-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
