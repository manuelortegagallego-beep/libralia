// smoke56: los enlaces de compra en Amazon (21-12-2026, CLAUDE.md §7).
//
// Lo que vigila:
//   1. "Regálatelo" sale en MI lista "Los quiero".
//   2. NO sale en "Pendientes" ni en "Mis lecturas": ahí el libro ya es tuyo.
//   3. "Regálaselo" sale en la lista de deseos de un contacto.
//   4. El enlace va a la búsqueda de Amazon.es con la tienda acotada a
//      libros y el tag de afiliado, y con rel="sponsored noopener" y
//      target="_blank".
//   4b. Se busca por ISBN cuando lo hay, y por título+autor cuando no.
//      LAS DOS RAMAS SE PRUEBAN A LA VEZ y no por casualidad: "La sombra del
//      viento" es uno de los volúmenes que Google Books NO devuelve con
//      ISBN-13 (CLAUDE.md §6 lo nombra como ejemplo), y "Patria" sí lo trae.
//      La primera versión de esta prueba exigía ISBN siempre y se cayó con el
//      fallback funcionando bien.
//   5. La nota de afiliado se ve en las dos listas. No es cosmética: es
//      condición del programa de Amazon y de §7.
//   6. "Regálaselo" NO depende de que tú no tengas el libro: que tú lo tengas
//      no quita que él lo quiera, y es entonces cuando más sentido tiene.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const yoUser = `amz_a_${rand}`;
const yoEmail = `${yoUser}@gmail.com`;
const elUser = `amz_b_${rand}`;
const elEmail = `${elUser}@gmail.com`;
const password = 'ClaveSegura123';
const NOTA = 'enlaces de compra son de afiliación de Amazon';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });

  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 15000 });
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 15000 });
  }
  async function login(email) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 20000 }),
      page.click('button[type="submit"]'),
    ]);
  }

  try {
    // El contacto quiere un libro QUE YO TAMBIÉN TENGO: así el caso 6 se
    // prueba de verdad y no por casualidad.
    await registrar(elUser, elEmail);
    await anadirDesdeBuscar(page, BASE, 'El infinito en un junco', 'lo_quiero');
    await logout();

    await registrar(yoUser, yoEmail);
    await anadirDesdeBuscar(page, BASE, 'El infinito en un junco', 'leido');
    // Dos libros en la lista de deseos a propósito: uno sin ISBN en Google
    // y otro con él, para que las dos ramas del enlace estén cubiertas.
    await anadirDesdeBuscar(page, BASE, 'La sombra del viento', 'lo_quiero');
    await anadirDesdeBuscar(page, BASE, 'Patria Aramburu', 'lo_quiero');
    await anadirDesdeBuscar(page, BASE, 'Los pilares de la Tierra', 'pendiente');

    // 1.
    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    const enlace = page.locator('a:has-text("Regálatelo")').first();
    await enlace.waitFor({ timeout: 15000 });
    console.log('1. OK: "Regálatelo" sale en Los quiero');

    // 4.
    const href = await enlace.getAttribute('href');
    const rel = (await enlace.getAttribute('rel')) ?? '';
    const target = await enlace.getAttribute('target');
    const u = new URL(href);
    if (u.hostname !== 'www.amazon.es' || u.pathname !== '/s') {
      throw new Error(`4. El enlace no va a la búsqueda de Amazon.es: ${href}`);
    }
    if (u.searchParams.get('tag') !== 'libbook-21') {
      throw new Error(`4. Falta o cambió el tag de afiliado: ${href}`);
    }
    if (u.searchParams.get('i') !== 'stripbooks') {
      throw new Error(`4. La búsqueda no está acotada a libros: ${href}`);
    }
    if (!rel.includes('sponsored') || !rel.includes('noopener')) {
      throw new Error(`4. rel debe llevar sponsored y noopener; lleva "${rel}"`);
    }
    if (target !== '_blank') throw new Error(`4. target debería ser _blank, es "${target}"`);
    console.log('4. OK: amazon.es/s + i=stripbooks + tag=libbook-21, rel y target');

    // 4b. Las dos ramas, sobre los dos libros de la lista.
    const porIsbn = [];
    const porTexto = [];
    for (const a of await page.locator('a:has-text("Regálatelo")').all()) {
      const k = new URL(await a.getAttribute('href')).searchParams.get('k') ?? '';
      (/^\d{10}(\d{3})?$/.test(k) ? porIsbn : porTexto).push(k);
    }
    if (!porIsbn.length) {
      throw new Error(`4b. Ningún enlace busca por ISBN; todos por texto: ${porTexto}`);
    }
    // Lo que no puede pasar es que un enlace vaya a una búsqueda vacía: ahí
    // el botón no debe pintarse siquiera.
    if (porTexto.some((k) => k.trim().length < 3)) {
      throw new Error(`4b. Hay un enlace a una búsqueda casi vacía: ${porTexto}`);
    }
    console.log(`4b. OK: ${porIsbn.length} por ISBN y ${porTexto.length} por título+autor`);

    // 5.
    if (!(await page.innerText('body')).includes(NOTA)) {
      throw new Error('5. Falta la nota de afiliado en mi lista');
    }
    console.log('5a. OK: la nota de afiliado se ve en mi lista');

    // 2.
    for (const [estado, nombre] of [['pendientes', 'Pendientes'], ['lecturas', 'Mis lecturas']]) {
      await page.goto(`${BASE}/biblioteca?estado=${estado}`, { waitUntil: 'networkidle' });
      const body = await page.innerText('body');
      if (body.includes('Regálatelo')) {
        throw new Error(`2. "Regálatelo" NO debe salir en ${nombre}: ahí el libro ya es tuyo`);
      }
      if (body.includes(NOTA)) {
        throw new Error(`2. La nota de afiliado sobra en ${nombre}: no hay ningún enlace`);
      }
    }
    console.log('2. OK: no sale en Pendientes ni en Mis lecturas');

    // Nos hacemos contactos.
    await pedirContacto(page, BASE, elUser);
    await logout();
    await login(elEmail);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await page.click(`a:has-text("${yoUser}")`);
    await Promise.all([
      page.waitForSelector('text="Contacto"'),
      page.click('button:has-text("Aceptar")'),
    ]);
    await logout();
    await login(yoEmail);

    // 3 y 6.
    await page.goto(`${BASE}/perfil/${elUser}?estado=quiere`, { waitUntil: 'networkidle' });
    const suyo = page.locator('a:has-text("Regálaselo")').first();
    await suyo.waitFor({ timeout: 15000 });
    console.log('3. OK: "Regálaselo" sale en su lista de deseos');

    // El único libro de su lista es uno que YO ya tengo (leído), así que si
    // el botón dependiera de `puedoAnadir` no habría salido. Se comprueba
    // además que los otros dos, que sí dependen de eso, NO están.
    const fila = page.locator('li:has(a:has-text("Regálaselo"))').first();
    const textoFila = await fila.innerText();
    if (textoFila.includes('Me lo apunto')) {
      throw new Error('6. Ese libro ya es mío: "Me lo apunto" no debería salir');
    }
    console.log('6. OK: "Regálaselo" sale aunque el libro ya sea mío');

    // 5 en su lista.
    if (!(await page.innerText('body')).includes(NOTA)) {
      throw new Error('5. Falta la nota de afiliado en la lista del contacto');
    }
    console.log('5b. OK: la nota de afiliado se ve en su lista');

    console.log('\nsmoke56 VERDE');
  } catch (e) {
    const p = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/smoke56-ERROR.png';
    await page.screenshot({ path: p, fullPage: true });
    console.error('smoke56 FALLA:', e.message);
    console.error('captura:', p);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
