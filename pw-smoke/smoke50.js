// smoke50: instalar Libbook en la pantalla de inicio (18-12-2026).
//
// Comprueba las cuatro situaciones, que son cuatro mensajes distintos:
//   1. recien registrado, sin nada dentro -> el banner NO sale en Inicio.
//   2. con un libro -> sale, y de un toque cuando Chrome ofrece el evento.
//      `beforeinstallprompt` no lo dispara Chromium bajo automatizacion, asi
//      que se lanza un evento sintetico: lo que se prueba es NUESTRO oyente y
//      NUESTRO boton, que es lo unico nuestro que hay en ese camino.
//   3. Safari de iPhone -> no hay API ninguna: tiene que salir la instruccion
//      de "Compartir -> Anadir a pantalla de inicio".
//   4. navegador dentro de otra app (WhatsApp) -> no se puede instalar: tiene
//      que salir la salida, copiar el enlace.
// Y que el service worker queda registrado (sin el, Chrome no dispara el
// evento del caso 2) y que la entrada permanente esta en Mi cuenta.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const U = `inst_${rand}`;
const password = 'ClaveSegura123';

// Safari de un iPhone de verdad, y el navegador que WhatsApp abre dentro de
// si mismo en ese mismo iPhone: el segundo no lleva el token "Safari/".
const UA_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const UA_DENTRO =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const shot = (page, n) => page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });

  // Un contexto por "aparato": la UA solo se puede fijar al crearlo.
  async function abrir(userAgent) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      ...(userAgent ? { userAgent } : {}),
      storageState: guardado,
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.setDefaultNavigationTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    return { ctx, page };
  }

  let guardado = undefined;

  // Chromium bajo automatizacion no dispara `beforeinstallprompt`. Se lanza
  // uno igual al de Chrome y se mira si NUESTRO codigo lo recoge. Hay que
  // repetirlo tras cada carga: el evento vive en memoria, como el de verdad.
  // El estado de sesion que se reutiliza entre "aparatos" arrastra tambien el
  // localStorage, y ahi quedo el "Ahora no" del paso 2. Se olvida para que los
  // dos ultimos casos midan el navegador y no aquel descarte.
  async function olvidarDescarte(page) {
    await page.evaluate(() => localStorage.removeItem('libbook_instalar_oculto'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main, body');
  }

  const ofrecer = (page) => page.evaluate(() => {
    const e = new Event('beforeinstallprompt');
    window.__pedido = false;
    e.prompt = async () => { window.__pedido = true; };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });

  try {
    // --- 1. recien registrado: el banner no se asoma -----------------------
    const primero = await abrir(null);
    let page = primero.page;

    await registrar(page, BASE, { username: U, email: `${U}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${U}`);
    // Con el evento ofrecido: asi la comprobacion mide la puerta de Inicio
    // (todavia no tiene nada dentro) y no la ausencia del evento.
    await ofrecer(page);
    await page.waitForTimeout(1500);
    await shot(page, '50-1-recien-registrado-sin-banner');

    if (await page.locator('text=Instala Libbook').count()) {
      throw new Error('El banner sale a quien acaba de registrarse y no tiene nada');
    }

    // El service worker tiene que quedar registrado desde la primera carga:
    // sin el, Chrome no dispara `beforeinstallprompt` y no hay boton.
    let sw = null;
    for (let i = 0; i < 20 && !sw; i++) {
      sw = await page.evaluate(async () => {
        const r = await navigator.serviceWorker.getRegistration('/');
        const w = r && (r.active || r.installing || r.waiting);
        return w ? new URL(w.scriptURL).pathname : null;
      });
      if (!sw) await page.waitForTimeout(500);
    }
    if (sw !== '/sw.js') throw new Error(`El service worker no quedo registrado (${sw})`);

    // --- 2. con un libro dentro: el banner sale, y con boton ---------------
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'domcontentloaded' });
    await page.fill('#original_title', `Para instalar ${rand}`);
    await page.fill('#autor', 'Autora de prueba');
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);

    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`text=Hola, ${U}`);
    await ofrecer(page);
    await page.waitForSelector('text=Instala Libbook');
    await page.waitForSelector('button:has-text("Instalar")');
    await shot(page, '50-2-banner-con-boton');

    await page.click('button:has-text("Instalar")');
    if (!(await page.evaluate(() => window.__pedido))) {
      throw new Error('El boton "Instalar" no llamo a prompt()');
    }

    // Y se puede descartar: "Ahora no" lo quita y no vuelve al recargar.
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`text=Hola, ${U}`);
    await ofrecer(page);
    await page.waitForSelector('text=Instala Libbook');
    await page.click('button[aria-label="Ahora no"]');
    await page.waitForSelector('text=Instala Libbook', { state: 'detached' });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`text=Hola, ${U}`);
    await ofrecer(page);
    await page.waitForTimeout(1500);
    if (await page.locator('text=Instala Libbook').count()) {
      throw new Error('El banner vuelve despues de descartarlo');
    }

    // La entrada permanente de Mi cuenta no se descarta nunca.
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h2:has-text("Descárgate Libbook")');
    await shot(page, '50-3-entrada-permanente-en-mi-cuenta');

    guardado = await primero.ctx.storageState();
    await primero.ctx.close();

    // --- 3. Safari de iPhone: instrucciones, no boton ----------------------
    const iphone = await abrir(UA_IPHONE);
    page = iphone.page;
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await olvidarDescarte(page);
    await page.waitForSelector('text=Añadir a pantalla de inicio');
    if (await page.locator('button:has-text("Instalar")').count()) {
      throw new Error('En iPhone se ofrece un boton de instalar que no existe');
    }
    await shot(page, '50-4-iphone-instrucciones');
    await iphone.ctx.close();

    // --- 4. dentro de otra app: la salida, no un boton inutil --------------
    const dentro = await abrir(UA_DENTRO);
    page = dentro.page;
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await olvidarDescarte(page);
    await page.waitForSelector('text=Ábrelo en tu navegador');
    await page.waitForSelector('button:has-text("Copiar enlace")');
    if (await page.locator('button:has-text("Instalar")').count()) {
      throw new Error('Dentro de otra app se ofrece instalar, y ahi no se puede');
    }
    await shot(page, '50-5-dentro-de-otra-app');
    await dentro.ctx.close();

    if (errors.length) throw new Error('Errores de pagina: ' + errors.join(' | '));
    console.log('OK: instalar la app se ofrece cuando toca y como toca en cada navegador.');
    console.log(`usuario: ${U}`);
  } catch (e) {
    console.log('FALLO: ' + e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
