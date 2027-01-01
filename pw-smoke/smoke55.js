// smoke55: el buscador de Personas (20-12-2026, CLAUDE.md §12; reescrito el
// 02-01-2027 al modelo de seguir, §4.24).
//
// LO QUE DECIA ESTA PRUEBA Y YA NO ES VERDAD, reescrito y no silenciado:
// hablaba de "Contactos", de "Enviar solicitud" y de aceptar en una segunda
// sesion. Desde el 01-01-2027 el vinculo es unilateral y el perfil nace
// publico, asi que seguir es UN paso y no hay nada que aceptar; la pantalla
// se llama Personas y sus pestanas son Siguiendo / Seguidores / Lo que leen
// / Mensajes ("Solicitudes" solo con el perfil en privado).
//
// Lo que sigue vigilando, que es lo mismo de siempre con otro vocabulario:
//   1. Las pestanas son las de hoy y "Buscar" no es una de ellas.
//   2. ?tab=buscar no se rompe: cae en la pestana con el buscador.
//   3. A un desconocido se le ofrece seguirle.
//   4. Ya seguido, no se vuelve a ofrecer: sale en la lista como "Siguiendo".
//   5. El icono de mensaje SOLO con vinculo mutuo (§4.20).
//   6. El campo filtra en memoria a quien ya sigues.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const { seguirA } = require('./seguir-a');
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
    for (const esperada of ['Siguiendo', 'Seguidores', 'Lo que leen', 'Mensajes']) {
      if (!pestanas.includes(esperada)) {
        throw new Error(`1. Falta la pestana "${esperada}". Hay: ${pestanas}`);
      }
    }
    if (/\bBuscar\b/.test(pestanas)) {
      throw new Error(`1. La pestana "Buscar" sigue ahi: ${pestanas}`);
    }
    // "Solicitudes" NO se pinta con el perfil publico, que es como nace: el
    // trigger acepta el seguimiento al insertarlo y no hay nada que atender.
    if (pestanas.includes('Solicitudes')) {
      throw new Error(`1. "Solicitudes" se pinta con el perfil publico: ${pestanas}`);
    }
    await shot('s55-01-pestanas');
    console.log('1. OK: las pestanas de hoy, sin "Buscar" y sin "Solicitudes"');

    // 2. El enlace viejo no se rompe.
    await page.goto(`${BASE}/contactos?tab=buscar`, { waitUntil: 'networkidle' });
    if (!(await page.locator('#q').count())) {
      throw new Error('2. ?tab=buscar no cae en la pestana con el buscador');
    }
    console.log('2. OK: ?tab=buscar sigue llevando a algun sitio util');

    // 3. Un desconocido: se ofrece seguirle.
    if (!(await buscarFuera(B))) {
      throw new Error('3. No se ofrece buscar fuera a un desconocido');
    }
    let body = await page.innerText('body');
    if (!/\bSeguir\b/.test(body)) {
      throw new Error('3. No se ofrece "Seguir" a un desconocido');
    }
    await shot('s55-03-desconocido');
    console.log('3. OK: a un desconocido se le ofrece seguirle');

    // Se le sigue desde aqui mismo. Con el perfil de B publico entra ya
    // aceptado, asi que el boton pasa a "Siguiendo" y no a "Solicitado".
    await page.locator('button:has-text("Seguir")').first().click();
    await page.waitForSelector('button:has-text("Siguiendo")', { timeout: 30000 });

    // 4. Ya le sigues: sale en la lista y no se vuelve a ofrecer seguirle.
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(B)) throw new Error('4. A quien sigues no sale en la lista');
    if (await buscarFuera(B)) {
      throw new Error('4. Se ofrece buscar fuera a alguien que ya sigues');
    }
    if (!(await page.locator('button:has-text("Siguiendo")').count())) {
      throw new Error('4. La fila no dice que ya le sigues');
    }
    await shot('s55-04-ya-le-sigo');
    console.log('4. OK: a quien ya sigues no se le ofrece seguirle otra vez');

    // 5. EL ICONO DE MENSAJE SOLO CON VINCULO MUTUO (§4.20). Ahora mismo A
    //    sigue a B y B no sigue a A, asi que NO debe ofrecerse: llevaria a
    //    una conversacion que no deja escribir.
    if (await page.locator(`a[href="/mensajes/${B}"]`).count()) {
      throw new Error('5. Se ofrece escribir sin vinculo mutuo');
    }
    await logout();
    await login(B);
    await seguirA(page, BASE, A);
    await logout();
    await login(A);
    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    if (!(await page.locator(`a[href="/mensajes/${B}"]`).count())) {
      throw new Error('5. Con vinculo mutuo no se ofrece escribirle');
    }
    await shot('s55-05-mutuo');
    console.log('5. OK: escribir solo se ofrece cuando os seguis los dos');

    // 6. El campo filtra en memoria a quien ya sigues.
    await page.fill('#q', 'zzz_que_no_existe');
    await page.waitForTimeout(600);
    body = await page.innerText('body');
    if (body.includes(B)) {
      throw new Error('6. El filtro no quita a quien no encaja');
    }
    if (!body.includes('Nadie de esa lista encaja')) {
      throw new Error('6. No se dice que el filtro no ha encontrado nada');
    }
    await page.fill('#q', B.slice(0, 6));
    await page.waitForTimeout(600);
    body = await page.innerText('body');
    if (!body.includes(B)) throw new Error('6. El filtro no encuentra por su prefijo');
    await shot('s55-06-filtro');
    console.log('6. OK: el campo filtra segun tecleas');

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
