// El aviso de un comentario lleva al hilo, y se responde desde el propio aviso
// (15-12-2026).
//
// El caso que estaba roto: Cris comenta en el evento de Bob, donde Ana ya
// había comentado. A Ana le avisan, pero la conversación vive en el muro de
// Bob —no en su biblioteca, y puede que ni tenga el libro—, así que el aviso
// la mandaba a su propia ficha, donde no hay nada de eso.
//
// Se comprueba: que Ana llega al hilo y lo lee entero, que responde sin salir
// de Notificaciones, que a Bob (dueño del evento) su aviso lo lleva a la ficha
// de su libro, y que quien no ve el evento tampoco ve el hilo escribiendo la
// URL a mano.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { seguirA } = require('./seguir-a');
const { registrar: altaDeCuenta } = require('./registrar');
// El titulo lo decide el buscador, asi que se lee del helper en vez de
// escribirlo a mano (20-12-2026).
const escaparRegex = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');


// Por defecto el servidor de desarrollo; con BASE se apunta a `next start`,
// que es donde se distingue un fallo de verdad del ruido del devtools de Next.
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `hil_a_${rand}`;
const bob = `hil_b_${rand}`;
const cris = `hil_c_${rand}`;
const eva = `hil_e_${rand}`;
const shots = [];
const errores = [];

// React mide los segmentos en el "performance track" del navegador y a veces
// calcula un inicio posterior al fin, que el navegador rechaza. Es ruido del
// modo desarrollo, no de la app: el código que emite esas medidas está solo en
// react-server-dom-*.browser.development.js (6 veces) y no en el .production.js
// (0 veces), así que no llega a ningún usuario. Se ignora ESTE mensaje y nada
// más: lo demás sigue tumbando la prueba, que es como se cazan las regresiones.
const RUIDO_DE_DESARROLLO = /Failed to execute 'measure' on 'Performance'/;

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const p = await c.newPage();
    const anotar = (t) => {
      if (!RUIDO_DE_DESARROLLO.test(t)) errores.push(t.slice(0, 180));
    };
    p.on('console', (m) => m.type() === 'error' && anotar(m.text()));
    p.on('pageerror', (e) => anotar(String(e)));
    return p;
  };
  const shot = async (page, n) => {
    const r = `${DIR}/${n}.png`;
    await page.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };
  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };
  const hacerContacto = async (pInvitado, pDuenyo, invitado, destino) => {
    // Desde la apertura (§4.24) un perfil nace PUBLICO, asi que seguir se
    // acepta al insertar y NO hay nada que aceptar: el boton que esperaba
    // esta prueba no existe. Se siguen los DOS para conservar el vinculo
    // mutuo que daba por hecho.
    await seguirA(pInvitado, BASE, destino);
    await seguirA(pDuenyo, BASE, invitado);
  };
  // Abre la caja de escribir, que se llama "Comentar" si no hay ninguno y
  // "Añadir un comentario" si ya los hay.
  const abrirCaja = async (page) => {
    const boton = page
      .locator('button:has-text("Comentar"), button:has-text("Añadir un comentario")')
      .locator('visible=true')
      .first();
    await boton.waitFor({ timeout: 20000 });
    await boton.click();
  };
  const comentarEnFeed = async (page, texto) => {
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    await abrirCaja(page);
    await page.locator('textarea[id^="comentario-"]').locator('visible=true').first().fill(texto);
    await page.locator('button:has-text("Publicar")').locator('visible=true').first().click();
    await page.waitForTimeout(2500);
  };

  let pa, pb, pc, pe;
  try {
    pa = await ctx();
    pb = await ctx();
    pc = await ctx();
    pe = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    await registrar(pc, cris);
    await registrar(pe, eva);
    console.log('1. cuatro cuentas creadas');

    // Bob comparte un alta.
    const urlLibro = await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    const ficha = urlLibro;
    console.log('2. Bob comparte un alta');

    // Ana y Cris son contactos de Bob, pero NO entre ellas: así el aviso que
    // recibe Ana viene de alguien a quien no conoce.
    await hacerContacto(pa, pb, ana, bob);
    await hacerContacto(pc, pb, cris, bob);
    console.log('3. Ana y Cris son contactos de Bob, pero no entre ellas');

    await comentarEnFeed(pa, 'A mi me gusto mucho');
    console.log('4. Ana comenta en el evento de Bob');

    await comentarEnFeed(pc, 'Pues a mi se me hizo largo');
    console.log('5. Cris comenta en el mismo evento');

    // 6. A Ana le avisan, y el aviso lleva al HILO, no a su ficha.
    await pa.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    let texto = await pa.locator('main').first().innerText();
    const avisada = new RegExp(`ha comentado en «${escaparRegex(anadirDesdeBuscar.titulo)}»`).test(texto);
    console.log(`6. a Ana le avisa el comentario de Cris: ${avisada}`);
    if (!avisada) throw new Error(`Ana no recibe aviso: ${texto.slice(0, 400)}`);
    await shot(pa, 's39-01-aviso-de-ana');

    const enlace = pa.locator('a[href^="/actividad/"]').locator('visible=true').first();
    await enlace.waitFor({ timeout: 10000 });
    const urlHilo = await enlace.getAttribute('href');
    const llevaAlHilo = /^\/actividad\/(alta|lectura)\//.test(urlHilo || '');
    console.log(`7. el aviso apunta al hilo (${urlHilo}): ${llevaAlHilo}`);
    if (!llevaAlHilo) throw new Error(`El aviso no apunta al hilo: ${urlHilo}`);

    // 8. Y el hilo enseña la conversación entera, la de Ana y la de Cris.
    await pa.goto(`${BASE}${urlHilo}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    texto = await pa.locator('main').first().innerText();
    const hiloCompleto =
      texto.includes('A mi me gusto mucho') && texto.includes('Pues a mi se me hizo largo');
    console.log(`8. el hilo enseña los dos comentarios: ${hiloCompleto}`);
    if (!hiloCompleto) throw new Error(`Hilo incompleto: ${texto.slice(0, 400)}`);
    await shot(pa, 's39-02-hilo');

    // 9. Ana responde SIN SALIR de Notificaciones.
    await pa.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa.locator('button:has-text("Responder")').locator('visible=true').first().click();
    await pa
      .locator('textarea[id^="responder-"]')
      .locator('visible=true')
      .first()
      .fill('Pues a mi el final me parecio redondo');
    await pa.locator('button:has-text("Publicar")').locator('visible=true').first().click();
    await pa.waitForTimeout(3000);
    texto = await pa.locator('main').first().innerText();
    const respondido = texto.includes('Respuesta publicada');
    console.log(`9. Ana responde desde el propio aviso: ${respondido}`);
    if (!respondido) throw new Error(`No confirma la respuesta: ${texto.slice(0, 400)}`);
    await shot(pa, 's39-03-respuesta-publicada');

    // 10. Y esa respuesta está de verdad en el hilo.
    await pa.goto(`${BASE}${urlHilo}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    texto = await pa.locator('main').first().innerText();
    const guardada = texto.includes('Pues a mi el final me parecio redondo');
    console.log(`10. la respuesta está en el hilo: ${guardada}`);
    if (!guardada) throw new Error(`La respuesta no se guardó: ${texto.slice(0, 400)}`);

    // 11. A Bob, dueño del evento, su aviso lo lleva a la ficha de su libro:
    // el feed no enseña lo propio, así que el hilo lo tiene allí.
    // La ficha vive en /libros/<slug> desde el 29-12-2026 (§12) y la URL por
    // uuid redirige alli con un 308. `urlLibro` es la de uuid, asi que hay que
    // resolver a donde lleva antes de comparar: si no, la prueba dice que Bob
    // "no acaba en su ficha" estando justo en ella.
    await pb.goto(ficha, { waitUntil: 'networkidle' });
    // Y se ESPERA a que la redireccion acabe: con `domcontentloaded` se leia
    // la URL de antes del 308 y la comparacion fallaba contra si misma.
    const porUuid = new URL(ficha).pathname;
    await pb.waitForURL((u) => u.pathname !== porUuid, { timeout: 20000 }).catch(() => {});
    const fichaCanonica = pb.url();

    await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const suyo = pb.locator('a[href^="/actividad/"]').locator('visible=true').first();
    await suyo.waitFor({ timeout: 10000 });
    await suyo.click();
    await pb.waitForURL(/\/libros\//, { timeout: 20000 });
    await pb.waitForTimeout(2000);
    texto = await pb.locator('main').first().innerText();
    const enSuFicha =
      pb.url().startsWith(fichaCanonica) && texto.includes('Comentarios de otros lectores');
    console.log(`11. al dueño su aviso lo lleva a la ficha de su libro: ${enSuFicha}`);
    if (!enSuFicha) throw new Error(`Bob acaba en ${pb.url()}: ${texto.slice(0, 300)}`);
    await shot(pb, 's39-04-ficha-del-dueno');

    // 12. Eva, que no ve el evento, tampoco ve el hilo escribiendo la URL.
    await pe.goto(`${BASE}${urlHilo}`, { waitUntil: 'networkidle' });
    await pe.waitForTimeout(2500);
    texto = await pe.locator('main').first().innerText();
    const tapado =
      !texto.includes('A mi me gusto mucho') &&
      !texto.includes('Pues a mi se me hizo largo') &&
      texto.includes('Esto ya no está aquí');
    console.log(`12. quien no ve el evento no ve el hilo: ${tapado}`);
    if (!tapado) throw new Error(`Eva ve algo que no debe: ${texto.slice(0, 400)}`);
    await shot(pe, 's39-05-eva-no-ve-nada');

    if (errores.length) throw new Error(`Errores de consola: ${errores.join(' | ')}`);

    console.log('\nOK: el aviso de un comentario lleva al hilo y se responde desde el aviso.');
    console.log(`ana: ${ana} | bob: ${bob} | cris: ${cris} | eva: ${eva}`);
    console.log(`screenshots: ${shots.join(', ')}`);
  } catch (e) {
    console.log(`\nFALLO: ${e.message}`);
    if (errores.length) console.log(`consola: ${errores.join(' | ')}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
