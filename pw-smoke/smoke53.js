// smoke53: mensajes directos entre contactos (20-12-2026, CLAUDE.md §4.20).
//
// Lo que vigila, por este orden:
//   1. Sin ser contactos no se puede escribir.
//   2. Siendo contactos, A escribe a B desde su perfil y B lo recibe.
//   3. B lo ve con punto morado en Contactos -> Mensajes y le llega aviso.
//   4. B contesta y A lo ve.
//   5. Un tercero no ve nada de esa conversacion.
//   6. B bloquea a A: la conversacion desaparece de LOS DOS lados.
//   7. B desbloquea: vuelve entera, con su historial.
//   8. Deshacen el contacto: el historial sigue, pero ya no se escribe.
//
// Los puntos 6, 7 y 8 son las reglas que mas facil seria romper sin darse
// cuenta, porque son justo las que distinguen "tapado" de "borrado".

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `msg_a${rand}`, B = `msg_b${rand}`, C = `msg_c${rand}`;
const password = 'ClaveSegura123';
const DE_A = `Hola, acabo de terminar un librazo ${rand}`;
const DE_B = `Cuentame cual ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  const shot = (n) => page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });

  async function registrar(u) {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${u}`);
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'domcontentloaded' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login');
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(BASE + '/'), page.click('button[type="submit"]')]);
  }
  async function escribir(destino, texto) {
    await page.goto(`${BASE}/mensajes/${destino}`, { waitUntil: 'networkidle' });
    await page.fill('#mensaje', texto);
    await page.click('button:has-text("Enviar")');
    await page.waitForSelector(`text=${texto}`, { timeout: 20000 });
  }

  try {
    await registrar(C);
    await logout();
    await registrar(B);
    await logout();
    await registrar(A);

    // 1. Sin ser contactos no hay caja de escribir: el historial se lee, pero
    //    escribir exige contacto aceptado (§4.20). La pantalla lo dice.
    await page.goto(`${BASE}/mensajes/${B}`, { waitUntil: 'networkidle' });
    let body = await page.innerText('body');
    if (await page.locator('#mensaje').count()) {
      throw new Error('1. Se puede escribir a alguien que no es contacto');
    }
    // El texto cambio con el modelo de seguir (01-01-2027): los mensajes
    // exigen seguimiento MUTUO (CLAUDE.md §4.20), asi que la pantalla dice
    // «Ya no os seguis los dos». Se reescribe, no se silencia.
    if (!body.includes('Ya no os seguís los dos')) {
      throw new Error('1. No se explica por que no se puede escribir');
    }
    await shot('s53-01-sin-mutuo');
    console.log('1. OK: sin seguimiento mutuo no hay caja de escribir');

    // Se siguen LOS DOS. Hacen falta las dos vueltas: los mensajes exigen
    // seguimiento mutuo (§4.20), que es lo que mantiene en pie las dos
    // razones de no abrirlos a desconocidos. Antes esto era pedir + aceptar
    // en dos sesiones; ahora son dos «Seguir», uno en cada una.
    await seguirA(page, BASE, B);
    await logout();
    await login(B);
    await seguirA(page, BASE, A);
    await logout();

    // 2. El boton "Enviar mensaje" sale en el perfil de un contacto, y lleva
    //    a la conversacion.
    await login(A);
    await page.goto(`${BASE}/perfil/${B}`, { waitUntil: 'networkidle' });
    const boton = page.locator('a:has-text("Enviar mensaje")');
    if (!(await boton.count())) {
      throw new Error('2. No sale "Enviar mensaje" en el perfil de quien te sigue y sigues');
    }
    await Promise.all([page.waitForURL(new RegExp(`/mensajes/${B}$`)), boton.click()]);
    await page.fill('#mensaje', DE_A);
    await page.click('button:has-text("Enviar")');
    await page.waitForSelector(`text=${DE_A}`, { timeout: 20000 });
    await shot('s53-02-escrito');
    console.log('2. OK: A escribe a B desde su perfil');

    await logout();

    // 3. B lo tiene en su bandeja, con punto morado, y ademas le ha llegado
    //    aviso. El aviso NO copia el texto (§4.9): dice quien, no que.
    await login(B);
    await page.goto(`${BASE}/contactos?tab=mensajes`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(DE_A)) throw new Error('3. B no ve el mensaje en su bandeja');
    if (!(await page.locator('[aria-label*="sin leer"]').count())) {
      throw new Error('3. No hay punto morado sobre un mensaje sin leer');
    }
    await shot('s53-03-bandeja');

    await page.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes('te ha escrito un mensaje')) {
      throw new Error('3. No llega el aviso de mensaje');
    }
    if (body.includes(DE_A)) {
      throw new Error('3. El aviso copia el texto del mensaje (§4.9)');
    }
    console.log('3. OK: bandeja con punto morado y aviso sin copiar el texto');

    // 4. B contesta; A lo ve.
    await escribir(A, DE_B);
    await logout();
    await login(A);
    await page.goto(`${BASE}/mensajes/${B}`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(DE_B)) throw new Error('4. A no ve la respuesta de B');
    await shot('s53-04-conversacion');
    console.log('4. OK: ida y vuelta');
    await logout();

    // 5. C no ve nada: ni la conversacion ni los mensajes.
    await login(C);
    await page.goto(`${BASE}/contactos?tab=mensajes`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (body.includes(DE_A) || body.includes(DE_B)) {
      throw new Error('5. Un tercero ve una conversacion ajena');
    }
    console.log('5. OK: un tercero no ve nada');
    await logout();

    // 6. B bloquea a A: la conversacion se tapa en LOS DOS lados, tambien
    //    para quien bloquea (private.conversacion_mia mira is_blocked_between,
    //    que es simetrico).
    await login(B);
    await page.goto(`${BASE}/perfil/${A}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Bloquear")');
    await page.click('button:has-text("Sí, bloquear")');
    await page.waitForTimeout(2500);
    await page.goto(`${BASE}/contactos?tab=mensajes`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (body.includes(DE_A) || body.includes(DE_B)) {
      throw new Error('6. Quien bloquea sigue viendo la conversacion');
    }
    await shot('s53-06-bloqueado-b');
    await logout();

    await login(A);
    await page.goto(`${BASE}/contactos?tab=mensajes`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (body.includes(DE_A) || body.includes(DE_B)) {
      throw new Error('6. El bloqueado sigue viendo la conversacion');
    }
    console.log('6. OK: el bloqueo tapa la conversacion en los dos lados');
    await logout();

    // 7. B desbloquea: vuelve entera. Tapado, no borrado (§4.7).
    await login(B);
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Desbloquear")');
    await page.waitForTimeout(2500);
    await page.goto(`${BASE}/contactos?tab=mensajes`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(DE_B) && !body.includes(DE_A)) {
      throw new Error('7. Desbloquear no devuelve la conversacion');
    }
    await shot('s53-07-desbloqueado');
    console.log('7. OK: desbloquear devuelve la conversacion con su historial');

    // 8. Se rompe el mutuo: el historial SIGUE, pero ya no se escribe. Es la
    //    regla que mas facil seria romper "limpiando" al quitar.
    //
    //    B quita a A de sus seguidores, que es lo que sustituye a "Eliminar
    //    contacto" desde el 01-01-2027 (§4.24). Da igual por que lado se
    //    rompa: lo que exige la caja de escribir es que os sigais LOS DOS.
    await page.goto(`${BASE}/perfil/${A}`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Quitar de mis seguidores")');
    await page.click('button:has-text("Sí, quitar")');
    await page.waitForTimeout(2500);

    await page.goto(`${BASE}/mensajes/${A}`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(DE_A) || !body.includes(DE_B)) {
      throw new Error('8. Dejar de seguiros ha borrado el historial');
    }
    if (await page.locator('#mensaje').count()) {
      throw new Error('8. Se puede seguir escribiendo sin seguimiento mutuo');
    }
    if (!body.includes('Lo que os escribisteis sigue estando')) {
      throw new Error('8. No se explica que el historial sigue');
    }
    await shot('s53-08-sin-mutuo-con-historial');
    console.log('8. OK: el historial sigue, la caja de escribir no');

    if (errors.length) throw new Error('Errores de pagina: ' + errors.join(' | '));
    console.log('\nsmoke53 VERDE');
  } catch (e) {
    console.error('smoke53 ROJO:', e.message);
    await shot('s53-ERROR');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
