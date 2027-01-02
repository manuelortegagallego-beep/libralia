// smoke56: los enlaces de compra en Amazon (21-12-2026, CLAUDE.md §7;
// reescrito el 02-01-2027).
//
// DOS COSAS QUE ESTA PRUEBA AFIRMABA Y YA NO SON VERDAD. Se reescriben, no se
// silencian:
//   * El botón ya no cuelga de la tarjeta: VIVE DENTRO DEL MODAL del libro
//     desde el 28-12-2026 (§12), y ahí lo pinta el modal SIEMPRE, en todas
//     las pantallas. Lo único que pone cada lista es cómo se llama.
//   * Por eso el caso 2 —"no sale en Pendientes ni en Mis lecturas"— queda
//     derogado: ahí sale, y se llama "Cómpralo en Amazon".
//   * Y la nota de afiliado se fue al PIE DE LA APP el 29-12-2026, una sola
//     vez y en todas las pantallas (§7). `NotaAfiliado` se borró.
//
// Lo que vigila:
//   1. "Regálatelo" sale en el modal de MI lista "Los quiero".
//   2. En "Pendientes" y "Mis lecturas" el botón también sale, y se llama
//      "Cómpralo en Amazon".
//   3. "Regálaselo" sale en la lista de deseos de alguien a quien sigues.
//   4. El enlace va a la búsqueda de Amazon.es con la tienda acotada a
//      libros y el tag de afiliado, y con rel="sponsored noopener" y
//      target="_blank".
//   4b. Se busca por ISBN cuando lo hay, y por título+autor cuando no.
//      LAS DOS RAMAS SE PRUEBAN A LA VEZ y no por casualidad: "La sombra del
//      viento" es uno de los volúmenes que Google Books NO devuelve con
//      ISBN-13 (§6 lo nombra como ejemplo), y "Patria" sí lo trae.
//   5. La declaración de afiliado se ve en el pie. No es cosmética: es
//      condición del programa de Amazon y de §7.
//   6. "Regálaselo" NO depende de que tú no tengas el libro: que tú lo tengas
//      no quita que él lo quiera, y es entonces cuando más sentido tiene.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA } = require('./seguir-a');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const yoUser = `amz_a_${rand}`;
const yoEmail = `${yoUser}@gmail.com`;
const elUser = `amz_b_${rand}`;
const elEmail = `${elUser}@gmail.com`;
const password = 'ClaveSegura123';
const NOTA = 'En calidad de Afiliado de Amazon';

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

  // El botón de compra vive dentro del modal del libro (§12, 28-12-2026).
  async function abrirModal(ambito) {
    await ambito.locator('button').first().click();
    const modal = page.locator('dialog[open]');
    await modal.waitFor({ state: 'visible', timeout: 20000 });
    return modal;
  }
  async function cerrarModal() {
    const modal = page.locator('dialog[open]');
    if (await modal.count()) {
      // Por `aria-label`: desde el 02-01-2027 el cierre es una «×» arriba
      // a la derecha y no un boton con la palabra "Cerrar" al pie.
      await modal.getByRole('button', { name: 'Cerrar' }).first().click();
      await modal.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    }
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
    const tarjetas = page.locator('li:has(button)');
    await tarjetas.first().waitFor({ timeout: 20000 });
    let modal = await abrirModal(tarjetas.first());
    const enlace = modal.locator('a:has-text("Regálatelo")').first();
    await enlace.waitFor({ state: 'visible', timeout: 15000 });
    console.log('1. OK: "Regálatelo" sale en el modal de Los quiero');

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
    await cerrarModal();

    // 4b. Las dos ramas, abriendo el modal de cada libro de la lista.
    const porIsbn = [];
    const porTexto = [];
    const cuantas = await tarjetas.count();
    for (let i = 0; i < cuantas; i++) {
      const m = await abrirModal(tarjetas.nth(i));
      const a = m.locator('a:has-text("Regálatelo")').first();
      if (await a.count()) {
        const k = new URL(await a.getAttribute('href')).searchParams.get('k') ?? '';
        (/^\d{10}(\d{3})?$/.test(k) ? porIsbn : porTexto).push(k);
      }
      await cerrarModal();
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
      throw new Error('5. Falta la declaración de afiliado en el pie');
    }
    console.log('5a. OK: la declaración de afiliado se ve en el pie');

    // 2. DEROGADO lo que decía antes: el modal pinta el botón también aquí,
    //    y es deliberado (§7, 28-12-2026). Lo que cambia es el rótulo.
    for (const [estado, nombre] of [['pendientes', 'Pendientes'], ['lecturas', 'Mis lecturas']]) {
      await page.goto(`${BASE}/biblioteca?estado=${estado}`, { waitUntil: 'networkidle' });
      const lista = page.locator('li:has(button)');
      await lista.first().waitFor({ timeout: 20000 });
      const m = await abrirModal(lista.first());
      const compra = m.locator('a:has-text("Cómpralo en Amazon")').first();
      if (!(await compra.count())) {
        throw new Error(`2. En ${nombre} el modal no ofrece comprar el libro`);
      }
      if (await m.locator('a:has-text("Regálatelo")').count()) {
        throw new Error(`2. En ${nombre} el botón se llama "Regálatelo", y ahí el libro ya es tuyo`);
      }
      await cerrarModal();
      if (!(await page.innerText('body')).includes(NOTA)) {
        throw new Error(`2. Falta la declaración de afiliado en ${nombre}`);
      }
    }
    console.log('2. OK: en Pendientes y Mis lecturas se llama "Cómpralo en Amazon"');

    // Nos hacemos contactos.
    await seguirA(page, BASE, elUser);
    await logout();
    await login(elEmail);
    // Aqui se aceptaba la solicitud. Ya no hace falta: el perfil de la
    // otra cuenta nace publico, asi que seguirla se acepta al insertar
    // y la pestana "Solicitudes" ni se pinta (CLAUDE.md §4.24).
    await logout();
    await login(yoEmail);

    // 3 y 6.
    await page.goto(`${BASE}/perfil/${elUser}?estado=quiere`, { waitUntil: 'networkidle' });
    const suyas = page.locator('li:has(button)');
    await suyas.first().waitFor({ timeout: 20000 });
    const mSuyo = await abrirModal(suyas.first());
    const suyo = mSuyo.locator('a:has-text("Regálaselo")').first();
    await suyo.waitFor({ state: 'visible', timeout: 15000 });
    console.log('3. OK: "Regálaselo" sale en su lista de deseos');

    // El único libro de su lista es uno que YO ya tengo (leído), así que si
    // el botón dependiera de `puedoAnadir` no habría salido. Se comprueba
    // además que "Me lo apunto", que sí depende de eso, NO está.
    if (await mSuyo.locator('button:has-text("Me lo apunto")').count()) {
      throw new Error('6. Ese libro ya es mío: "Me lo apunto" no debería salir');
    }
    console.log('6. OK: "Regálaselo" sale aunque el libro ya sea mío');
    await cerrarModal();

    // 5 en su lista.
    if (!(await page.innerText('body')).includes(NOTA)) {
      throw new Error('5. Falta la declaración de afiliado en la lista del contacto');
    }
    console.log('5b. OK: la declaración de afiliado se ve en su lista');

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
