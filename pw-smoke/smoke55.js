// smoke55: el buscador de Contactos (20-12-2026, CLAUDE.md §12).
//
// Dos cambios del mismo dia:
//   * La pestana "Buscar" desaparecio: el buscador vive dentro de la primera
//     pestana y su hueco lo ocupa "Mensajes". (Esa pestana se llamo "Tus
//     contactos" hasta el 21-12-2026; ahora es "Contactos" a secas.)
//   * Buscar a alguien que YA es contacto tuyo ya no ofrece "Enviar
//     solicitud" —esa solicitud no llegaba a ninguna parte—, sino el icono
//     de mensaje.
//
// Lo que vigila:
//   1. Las pestanas son las cuatro nuevas y "Buscar" ya no esta.
//   2. ?tab=buscar no se rompe: cae en "Contactos".
//   3. Buscar a un desconocido sigue ofreciendo "Enviar solicitud".
//   4. Con la solicitud enviada dice "Solicitud enviada", no la ofrece otra vez.
//   5. Ya aceptada, no ofrece solicitud y si ofrece escribirle.
//   6. El campo filtra en memoria los contactos que ya tienes.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `bus_a${rand}`, B = `bus_b${rand}`;
const password = 'ClaveSegura123';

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
  // Escribe en el campo y pulsa "Buscar @x en Libbook" si se ofrece.
  async function buscarFuera(u) {
    await page.fill('#q', u);
    const boton = page.locator(`button:has-text("Buscar @${u} en Libbook")`);
    if (!(await boton.count())) return false;
    await boton.click();
    await page.waitForTimeout(2500);
    return true;
  }

  try {
    await registrar(B);
    await logout();
    await registrar(A);

    // 1. Las pestanas.
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    // Solo la fila de pestanas de esta pantalla: `nav a` cogia tambien la
    // barra inferior, donde "Buscar" es la busqueda de LIBROS y tiene que
    // seguir ahi (CLAUDE.md 12).
    const pestanas = (await page.locator('a[href^="/contactos"]').allInnerTexts())
      .join(' | ');
    for (const esperada of ['Contactos', 'Sus lecturas', 'Mensajes', 'Solicitudes']) {
      if (!pestanas.includes(esperada)) {
        throw new Error(`1. Falta la pestana "${esperada}". Hay: ${pestanas}`);
      }
    }
    if (/\bBuscar\b/.test(pestanas)) {
      throw new Error(`1. La pestana "Buscar" sigue ahi: ${pestanas}`);
    }
    await shot('s55-01-pestanas');
    console.log('1. OK: cuatro pestanas, sin "Buscar"');

    // 2. El enlace viejo no se rompe.
    await page.goto(`${BASE}/contactos?tab=buscar`, { waitUntil: 'networkidle' });
    if (!(await page.locator('#q').count())) {
      throw new Error('2. ?tab=buscar no cae en la pestana con el buscador');
    }
    console.log('2. OK: ?tab=buscar sigue llevando a algun sitio util');

    // 3. Un desconocido: se ofrece la solicitud.
    if (!(await buscarFuera(B))) {
      throw new Error('3. No se ofrece buscar fuera a un desconocido');
    }
    let body = await page.innerText('body');
    if (!body.includes('Enviar solicitud')) {
      throw new Error('3. No se ofrece "Enviar solicitud" a un desconocido');
    }
    await shot('s55-03-desconocido');
    console.log('3. OK: a un desconocido se le ofrece la solicitud');

    await Promise.all([
      page.waitForURL(new RegExp(`/perfil/${B}$`)),
      page.click('button:has-text("Enviar solicitud")'),
    ]);

    // 4. Ya enviada: lo dice, no la vuelve a ofrecer.
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await buscarFuera(B);
    body = await page.innerText('body');
    if (!body.includes('Solicitud enviada')) {
      throw new Error('4. No dice que la solicitud ya esta enviada');
    }
    if (body.includes('Enviar solicitud')) {
      throw new Error('4. Sigue ofreciendo enviar una solicitud ya enviada');
    }
    await shot('s55-04-pendiente');
    console.log('4. OK: una solicitud enviada se dice, no se repite');

    await logout();
    await login(B);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await page.click(`a:has-text("${A}")`);
    await Promise.all([
      page.waitForSelector('text="Contacto"'),
      page.click('button:has-text("Aceptar")'),
    ]);
    await logout();

    // 5. Ya es contacto: EL FALLO QUE SE ARREGLA. Antes aqui salia "Enviar
    //    solicitud" sobre alguien que ya tenias, y esa solicitud la rechazaba
    //    la base sin decir por que.
    await login(A);
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(B)) throw new Error('5. El contacto aceptado no sale en la lista');
    if (await buscarFuera(B)) {
      throw new Error('5. Se ofrece buscar fuera a alguien que ya es contacto');
    }
    body = await page.innerText('body');
    if (body.includes('Enviar solicitud')) {
      throw new Error('5. Se ofrece "Enviar solicitud" a un contacto ya aceptado');
    }
    if (!(await page.locator(`a[href="/mensajes/${B}"]`).count())) {
      throw new Error('5. No se ofrece escribirle desde la lista de contactos');
    }
    await shot('s55-05-ya-contacto');
    console.log('5. OK: a un contacto no se le ofrece solicitud, se le ofrece mensaje');

    // 6. El campo filtra en memoria lo que ya tienes.
    await page.fill('#q', 'zzz_que_no_existe');
    await page.waitForTimeout(600);
    body = await page.innerText('body');
    if (body.includes(B)) {
      throw new Error('6. El filtro no quita a los contactos que no encajan');
    }
    if (!body.includes('Ninguno de tus contactos encaja')) {
      throw new Error('6. No se dice que el filtro no ha encontrado nada');
    }
    await page.fill('#q', B.slice(0, 6));
    await page.waitForTimeout(600);
    body = await page.innerText('body');
    if (!body.includes(B)) throw new Error('6. El filtro no encuentra un contacto por su prefijo');
    await shot('s55-06-filtro');
    console.log('6. OK: el campo filtra tus contactos segun tecleas');

    if (errors.length) throw new Error('Errores de pagina: ' + errors.join(' | '));
    console.log('\nsmoke55 VERDE');
  } catch (e) {
    console.error('smoke55 ROJO:', e.message);
    await shot('s55-ERROR');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
