const { chromium } = require('playwright');
const { crearCuentaConfirmada } = require('./cuenta-confirmada');

const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

// Alto VISIBLE de un iPhone con las barras de Safari puestas. El ancho es el
// del iPhone 17 en puntos CSS; el alto es menor que la pantalla a proposito,
// que es justo el caso que rompia.
const IPHONE = { width: 402, height: 700 };

const fallos = [];
function comprobar(ok, que) {
  if (!ok) fallos.push(que);
  console.log(`${ok ? 'OK  ' : 'FALLA'}  ${que}`);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: IPHONE });

  // Devuelve, para la pantalla actual: el borde superior de la barra fija (o
  // el alto del viewport si no hay barra) y el rectangulo del elemento que
  // se le pase.
  async function tapado(selector) {
    return page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return { existe: false };
      const nav = document.querySelector('nav[aria-label="Navegación principal"]');
      const techo = nav ? nav.getBoundingClientRect().top : window.innerHeight;
      const r = el.getBoundingClientRect();
      return { existe: true, abajo: r.bottom, techo, alto: window.innerHeight };
    }, selector);
  }

  try {
    // ---- 1. El viewport declara viewport-fit=cover
    await page.goto(`${BASE}/registro`, { waitUntil: 'networkidle' });
    const meta = await page.getAttribute('meta[name="viewport"]', 'content');
    console.log(`meta viewport: ${meta}`);
    comprobar(/viewport-fit=cover/.test(meta), 'el meta viewport declara viewport-fit=cover');

    // ---- 2. Ninguna pantalla usa ya 100vh
    const html = await page.content();
    comprobar(!/min-h-screen/.test(html), '/registro no usa min-h-screen');

    // ---- 3. Sesion. La cuenta se crea con la clave de servicio, ya
    //         confirmada, para NO mandar ni un correo (ver cuenta-confirmada.js).
    await crearCuentaConfirmada({ username, email, password });
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 20000 }),
      page.click('button[type="submit"]'),
    ]);

    // ---- 4. En las pantallas con barra, el pie legal (lo ultimo del main)
    //         tiene que quedar por encima de la barra al bajar del todo.
    for (const ruta of ['/', '/biblioteca', '/buscar', '/actividad', '/contactos']) {
      await page.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(250);
      const m = await tapado('main > :nth-last-child(2)');
      comprobar(
        m.existe && m.abajo <= m.techo + 1,
        `${ruta}: lo ultimo del contenido no queda bajo la barra (abajo=${Math.round(m.abajo)}, barra=${Math.round(m.techo)})`,
      );
      const clases = await page.getAttribute('main', 'class');
      comprobar(/min-h-dvh/.test(clases), `${ruta}: el marco usa min-h-dvh`);
      comprobar(
        /env\(safe-area-inset-bottom\)/.test(clases),
        `${ruta}: el padding de abajo suma el area segura`,
      );
    }

    // ---- 5. El boton de guardar del alta manual, que es el caso reportado
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(250);
    const guardar = await tapado('form button[type="submit"]');
    comprobar(
      guardar.existe && guardar.abajo <= guardar.techo + 1,
      `/libros/nuevo: el boton de guardar queda por encima de la barra (abajo=${Math.round(guardar.abajo)}, barra=${Math.round(guardar.techo)})`,
    );
    comprobar(
      guardar.existe && guardar.abajo <= guardar.alto,
      `/libros/nuevo: el boton de guardar entra en la pantalla (abajo=${Math.round(guardar.abajo)}, alto=${Math.round(guardar.alto)})`,
    );
    await page.screenshot({
      path: 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/58-alta-pie.png',
    });

    // ---- 6. La barra inferior se ve entera y pegada abajo
    const barra = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Navegación principal"]');
      const r = nav.getBoundingClientRect();
      const ult = nav.querySelectorAll('a');
      const u = ult[ult.length - 1].getBoundingClientRect();
      return { abajo: r.bottom, alto: window.innerHeight, pestanas: ult.length, ultimaAbajo: u.bottom };
    });
    comprobar(barra.pestanas === 5, `la barra tiene las 5 pestañas (${barra.pestanas})`);
    comprobar(
      Math.abs(barra.abajo - barra.alto) < 2,
      `la barra llega al borde inferior (abajo=${Math.round(barra.abajo)}, alto=${barra.alto})`,
    );
    comprobar(
      barra.ultimaAbajo <= barra.alto,
      `la etiqueta de la ultima pestaña se ve entera (abajo=${Math.round(barra.ultimaAbajo)})`,
    );
  } catch (e) {
    fallos.push(`EXCEPCION: ${e.message}`);
    console.log('EXCEPCION', e);
  } finally {
    await browser.close();
    console.log(fallos.length ? `\n${fallos.length} FALLOS` : '\nTODO VERDE');
    process.exit(fallos.length ? 1 : 0);
  }
})();
