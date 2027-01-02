// smoke64: el modal "Lleva Libbook contigo" (01-01-2027).
//
// QUE PRUEBA, y conviene leer tambien que NO prueba (abajo):
//   1. No sale a quien acaba de llegar y no ha tocado nada, por mucho que
//      pase el tiempo. El contador es de INTERACCION, no de reloj.
//   2. Tras tocar algo y ~75 s, sale, con el titulo y los dos bloques.
//   3. "Ahora no, gracias" lo cierra, deja la marca de 14 dias y no vuelve.
//   4. Con un <dialog> abierto el contador ESPERA: no se interrumpe una
//      accion que la persona acaba de empezar.
//   5. iPhone en Safari -> los tres pasos de "Compartir -> Anadir".
//   6. iPhone en CHROME -> NO salen los pasos de Safari: ahi ese gesto crea
//      un marcador, no la app, y las push no llegarian nunca. Este caso es
//      el que destapo el fallo que habia: hasta hoy se le daban las
//      instrucciones de Safari.
//   7. Navegador dentro de otra app (WhatsApp) -> la salida, no un boton que
//      no funcionaria.
//
// LO QUE NO PRUEBA, y va dicho: que suene un telefono. Hace falta un servicio
// push real y `web-push` exige https, asi que eso queda fuera igual que en
// smoke57. El permiso concedido se FINGE, porque Chromium bajo automatizacion
// deja `Notification.permission` en "denied" y no hay forma de concederlo. Y
// `beforeinstallprompt` tampoco lo dispara, asi que se lanza uno sintetico:
// lo que se mide es NUESTRO oyente y NUESTRO boton.
//
// El tiempo se mueve con `page.clock`, no esperando de verdad: son siete
// casos a 75 s cada uno.

require('./marcar-al-salir');
const { chromium } = require('playwright');
const { registrar } = require('./registrar');

const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const U = `llev_${rand}`;
const password = 'ClaveSegura123';

const UA_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const UA_IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/127.0.6533.107 Mobile/15E148 Safari/604.1';
const UA_DENTRO =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

// Chromium bajo automatizacion deja el permiso en "denied", y con eso
// `estadoPush()` devuelve "denegado" y el bloque de avisos no se ofrece. Se
// finge "default" para poder ver ese bloque, igual que smoke37 se hace pasar
// por Safari.
const FINGIR_PERMISO = `
  try {
    Object.defineProperty(Notification, 'permission', {
      configurable: true,
      get: () => 'default',
    });
  } catch {}
`;

// EL RELOJ FALSO AVANZA DE GOLPE, y eso destapo un fallo de la prueba que
// costo tres vueltas (01-01-2027): si `runFor` corre antes de que React haya
// hidratado, el intervalo del contador todavia no existe y esos segundos se
// pierden para siempre — el reloj ya no vuelve a moverse solo, asi que el
// modal no sale nunca. En local colaba por los pelos; contra el preview,
// que tarda mas, fallaba un caso distinto en cada vuelta.
//
// La senal exacta es el propio intervalo: se envuelve `setInterval` y se
// espera a que alguien pida uno de `LATIDO_MS`. No toca ni una linea de
// `src/` y no depende de que la pantalla pinte tal o cual cosa.
const MARCAR_LATIDO = `
  (() => {
    const orig = window.setInterval;
    window.__latido = false;
    window.setInterval = function (fn, ms, ...resto) {
      if (ms === 1000) window.__latido = true;
      return orig.call(this, fn, ms, ...resto);
    };
  })();
`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let guardado;
  const shot = (page, n) => page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });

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
    await page.addInitScript(FINGIR_PERMISO);
    await page.clock.install();
    // Va DESPUES de `clock.install()` a proposito: el reloj falso tambien
    // sustituye `setInterval`, y los init scripts corren en el orden en que
    // se registran, asi que este tiene que envolver al suyo y no al reves.
    await page.addInitScript(MARCAR_LATIDO);
    return { ctx, page };
  }

  const modal = (page) => page.locator('dialog[open]:has-text("Lleva Libbook contigo")');

  // Tocar algo y dejar correr el reloj. Son dos cosas y las dos hacen falta:
  // sin la primera el contador ni arranca.
  //
  // EL GESTO ES UNA TECLA, NO UN CLIC EN UNA COORDENADA. Un clic a ciegas
  // cae donde caiga, y el 01-01-2027 cayo encima de «Cuéntamelo con tus
  // palabras»: esa puerta solo se pinta con `ANTHROPIC_API_KEY` puesta
  // (§4.22), que en Preview esta y en local no, asi que la MISMA prueba
  // navegaba a /buscar en un sitio y no en el otro. Una tecla cuenta igual
  // como interaccion y no lleva a ninguna parte.
  // Espera a que el contador este en marcha antes de tocar el reloj.
  const latiendo = (page) => page.waitForFunction(() => window.__latido === true);

  async function usarDurante(page, ms) {
    await latiendo(page);
    await page.keyboard.press('Shift');
    await page.clock.runFor(ms);
    await page.waitForTimeout(400);
  }

  // Olvida el descarte que deja el caso 3: el storageState se arrastra entre
  // "aparatos" y con el, el localStorage.
  async function olvidarDescarte(page) {
    await page.evaluate(() => {
      localStorage.removeItem('libbook_llevatelo_oculto');
      sessionStorage.removeItem('libbook_llevatelo_visto');
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main, body');
  }

  try {
    // --- 1. sin tocar nada, no sale ---------------------------------------
    const primero = await abrir(null);
    let page = primero.page;

    await registrar(page, BASE, { username: U, email: `${U}@gmail.com`, password });
    await page.waitForSelector(`text=Hola, ${U}`);

    // Dos minutos de reloj SIN tocar nada.
    await latiendo(page);
    await page.clock.runFor(120000);
    await page.waitForTimeout(400);
    if (await modal(page).count()) {
      throw new Error('1: el modal sale sin que nadie haya tocado nada');
    }
    await shot(page, '64-1-sin-tocar-no-sale');

    // --- 2. tocando, sale a los ~75 s -------------------------------------
    await usarDurante(page, 80000);
    await modal(page).waitFor({ state: 'visible' });
    await shot(page, '64-2-sale');

    // CENTRADO EN LOS DOS EJES. `m-auto` no es decorativo: Preflight de
    // Tailwind pone `margin: 0` a todo y mata el centrado del navegador, y
    // eso ya paso con el modal de compartir un libro (§12, 27-12-2026).
    const caja = await modal(page).boundingBox();
    const vp = page.viewportSize();
    const dx = Math.abs(caja.x + caja.width / 2 - vp.width / 2);
    const dy = Math.abs(caja.y + caja.height / 2 - vp.height / 2);
    if (dx > 4) throw new Error(`2: el modal no esta centrado en horizontal (${dx}px)`);
    if (dy > 12) throw new Error(`2: el modal no esta centrado en vertical (${dy}px)`);

    // LA «×» VA ARRIBA A LA DERECHA (02-01-2027). Se comprueba midiendo, no
    // leyendo el CSS: el boton es `absolute right-[10px]` y eso solo cae a la
    // derecha si su contenedor es `relative`. Si alguien quita esa clase, el
    // absoluto cuelga del bloque contenedor inicial y se va a la izquierda
    // —el mismo fallo de §12 que mandaba el `sr-only` de Estrellas a 118px
    // fuera de la pantalla—, sin que tsc ni eslint digan nada.
    const equis = await modal(page).getByRole('button', { name: 'Cerrar' }).boundingBox();
    if (!equis) throw new Error('2: no hay boton de cerrar en el modal');
    if (equis.x < caja.x + caja.width / 2)
      throw new Error(`2: la «×» no esta a la derecha (x=${Math.round(equis.x)}, modal ${Math.round(caja.x)}-${Math.round(caja.x + caja.width)})`);
    if (equis.y > caja.y + 60)
      throw new Error(`2: la «×» no esta arriba (y=${Math.round(equis.y)}, modal empieza en ${Math.round(caja.y)})`);

    // Y ALGO EN LILA: cuando no hay boton de instalar de un toque, la nota
    // que dice como hacerlo a mano ES la accion principal y va resaltada
    // (02-01-2027). En gris el modal entero se leia sin una sola cosa
    // destacada. Se mide el color de fondo, que es lo que se ve.
    const hayLila = await modal(page).evaluate((m) =>
      [...m.querySelectorAll('*')].some((el) => {
        const f = getComputedStyle(el).backgroundColor;
        return f === 'rgb(237, 231, 251)' || f === 'rgb(91, 63, 224)';
      })
    );
    if (!hayLila) throw new Error('2: no hay ningun elemento resaltado en lila en el modal');

    const texto = await modal(page).innerText();
    for (const frase of [
      'Tu espacio de lectura, siempre a mano',
      'Acceso directo en tu móvil',
      'No te pierdas nada',
      'Activar notificaciones',
      'Ahora no, gracias',
      'Tú decides cuándo recibir notificaciones',
    ]) {
      if (!texto.includes(frase)) throw new Error(`2: falta en el modal: "${frase}"`);
    }
    // EL TEXTO NO PROMETE LO QUE NO LLEGA (§4.15): las push son de cuatro
    // cosas y un seguidor nuevo no suena.
    if (/nuevos seguidores/i.test(texto)) {
      throw new Error('2: el modal promete avisos de seguidores nuevos, que NO suenan (§4.15)');
    }

    // --- 3. "Ahora no" cierra y no vuelve ---------------------------------
    await modal(page).getByRole('button', { name: 'Ahora no, gracias' }).click();
    await modal(page).waitFor({ state: 'detached' });
    const marcado = await page.evaluate(() => localStorage.getItem('libbook_llevatelo_oculto'));
    if (!marcado) throw new Error('3: "Ahora no" no dejo la marca de los 14 dias');

    await usarDurante(page, 120000);
    if (await modal(page).count()) throw new Error('3: el modal vuelve tras decir "Ahora no"');
    await shot(page, '64-3-descartado');

    guardado = await primero.ctx.storageState();

    // --- 4. con un <dialog> abierto, el contador espera --------------------
    const cuarto = await abrir(null);
    page = cuarto.page;
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await olvidarDescarte(page);
    // Un <dialog open> cualquiera: lo que mira el contador es que no haya
    // ninguno, no cual es.
    await page.evaluate(() => {
      const d = document.createElement('dialog');
      d.id = 'otro';
      document.body.appendChild(d);
      d.showModal();
    });
    await usarDurante(page, 120000);
    if (await modal(page).count()) {
      throw new Error('4: el modal se abre encima de otro dialogo ya abierto');
    }
    // Al cerrarlo, el turno no se ha perdido: sigue contando.
    await page.evaluate(() => document.getElementById('otro').close());
    await usarDurante(page, 80000);
    await modal(page).waitFor({ state: 'visible' });
    await shot(page, '64-4-espera-al-dialogo');
    await cuarto.ctx.close();

    // --- 5. iPhone en Safari: los tres pasos ------------------------------
    const quinto = await abrir(UA_IPHONE);
    page = quinto.page;
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await olvidarDescarte(page);
    await usarDurante(page, 80000);
    await modal(page).waitFor({ state: 'visible' });
    const ios = await modal(page).innerText();
    if (!/Añadir a pantalla de inicio/i.test(ios)) {
      throw new Error('5: en Safari de iPhone no salen los pasos de instalacion');
    }
    if (/Añadir Libbook a mi móvil/.test(ios)) {
      throw new Error('5: en iPhone se ofrece el boton de un toque, que ahi no existe');
    }
    // Y NO se ofrecen los avisos hasta tener la app puesta: en iOS no llegan
    // sin eso, asi que el boton no podria funcionar.
    if (/Activar notificaciones/.test(ios)) {
      throw new Error('5: en iPhone sin instalar se ofrecen los avisos, que ahi no pueden llegar');
    }
    await shot(page, '64-5-iphone-safari');
    await quinto.ctx.close();

    // --- 6. iPhone en Chrome: NO los pasos de Safari ----------------------
    const sexto = await abrir(UA_IPHONE_CHROME);
    page = sexto.page;
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await olvidarDescarte(page);
    await usarDurante(page, 80000);
    await modal(page).waitFor({ state: 'visible' });
    const otro = await modal(page).innerText();
    if (/Añadir a pantalla de inicio/i.test(otro)) {
      throw new Error(
        '6: a Chrome de iPhone se le dan las instrucciones de Safari, y ahi crean un marcador, no la app'
      );
    }
    if (!/Safari/.test(otro)) {
      throw new Error('6: no se le dice que abra el enlace en Safari');
    }
    if (/Activar notificaciones/.test(otro)) {
      throw new Error('6: en iPhone sin instalar se ofrecen los avisos, que ahi no pueden llegar');
    }
    await shot(page, '64-6-iphone-chrome');
    await sexto.ctx.close();

    // --- 7. dentro de otra app --------------------------------------------
    const septimo = await abrir(UA_DENTRO);
    page = septimo.page;
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await olvidarDescarte(page);
    await usarDurante(page, 80000);
    await modal(page).waitFor({ state: 'visible' });
    const dentro = await modal(page).innerText();
    if (!/dentro de otra aplicación/i.test(dentro)) {
      throw new Error('7: dentro de otra app no se ofrece la salida');
    }
    await shot(page, '64-7-dentro-de-otra-app');
    await septimo.ctx.close();

    if (errors.length) throw new Error(`Errores de pagina: ${errors.join(' | ')}`);
    console.log('smoke64 OK');
  } catch (e) {
    console.error('smoke64 FALLO:', e.message);
    if (errors.length) console.error('Errores de pagina:', errors.join(' | '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
