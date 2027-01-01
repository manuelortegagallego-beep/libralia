// smoke65: lo que la apertura hizo posible (01-01-2027, CLAUDE.md §4.24).
//
// POR QUE: hasta la apertura, Libbook no podia ensenar NADA de nadie. Como
// todo vinculo era mutuo y aprobado y la interfaz solo ofrecia Privado y
// Contactos, nadie tenia contenido visible para un desconocido: una pestana
// de descubrimiento habria salido vacia siempre, y "opiniones de lectores"
// quedo anotada dos veces en §4.23 como «hoy no es posible». Esto prueba las
// dos mitades, que son las unicas que no tenian script.
//
// Lo que vigila:
//   1. "Descubrir" trae lo PUBLICO de alguien a quien no sigues, y
//      "Siguiendo" NO lo trae: son dos pestanas distintas y eso es el punto.
//   2. Ahi se puede reaccionar y comentar. Es el UNICO sitio donde la
//      apertura amplia quien puede ESCRIBIR (`feed_alta_visible` y
//      `feed_lectura_visible` ganan la rama publica), asi que es justo lo que
//      hay que ver funcionando de punta a punta.
//   3. "Lo que dicen otros lectores" sale en la ficha con la resena de un
//      desconocido. Eso no costo ni una linea de autorizacion: la consulta ya
//      iba con el cliente del usuario y ya resolvia los nombres con
//      `tarjetas_de_perfil`. Aparece solo en cuanto hay lecturas publicas.
//   4. Y lo PRIVADO no se cuela por ninguna de las dos vias.
require('./marcar-al-salir');
const { chromium } = require('playwright');
const { registrar } = require('./registrar');

const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const AUTORA = `abi_a${rand}`;
const MIRON = `abi_m${rand}`;
const PUBLICO = `Libro en abierto ${rand}`;
const PRIVADO = `Libro guardado ${rand}`;
const RESENA = `Una resena publica ${rand}`;
const COMENTARIO = `Comentario de un desconocido ${rand}`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(60000);
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  const fallos = [];
  const comprobar = (ok, que) => {
    console.log(`${ok ? 'OK  ' : 'MAL '} ${que}`);
    if (!ok) fallos.push(que);
  };
  const shot = (n) => page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });
  const texto = () => page.locator('body').innerText();

  async function salir() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'domcontentloaded' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(`${BASE}/login`);
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(`${BASE}/`),
      page.locator('form:has(#password) button[type="submit"]').click(),
    ]);
  }
  // La tarjeta de un evento, por el titulo del libro. Por el `li`, que es lo
  // que `EventoActividad` pinta.
  const tarjeta = (titulo) => page.locator(`li:has-text("${titulo}")`).first();

  try {
    // --- La autora publica uno en abierto y guarda otro en privado --------
    await registrar(page, BASE, {
      username: AUTORA,
      email: `${AUTORA}@gmail.com`,
      password,
    });

    // Compartir actividad, que es opt-in y sin el no hay feed (§4.5).
    //
    // Y PRIMERO EN PRIVADO, para dar de alta el libro que no debe verse. La
    // visibilidad de un LIBRO sale del perfil al darlo de alta y ya no se
    // cambia desde la app (§12): el toggle de la ficha es el de la lectura.
    // Asi que un libro privado no se puede fabricar de otra manera, y ponerle
    // la lectura en privado no basta — el libro seguiria siendo publico, que
    // es lo que esta prueba daba por hecho al primer intento.
    async function visibilidadPorDefecto(valor) {
      await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
      await page
        .locator(`label:has(input[name="default_visibility"][value="${valor}"])`)
        .first()
        .click();
      await page.check('input[name="share_activity"]');
      await page.click('button:has-text("Guardar cambios")');
      await page.waitForSelector('text=Perfil guardado.');
    }
    await visibilidadPorDefecto('private');

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', PRIVADO);
    await page.fill('#autor', 'Autora de prueba');
    await page.check('input[name="estado"][value="leido"]');
    await page.click('form button[type="submit"]:visible');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/);
    // POR TEXTO, no `button[type="submit"]`: ese coge el PRIMERO del
    // documento, y hay otro antes que no se ve (vive dentro de un <dialog>
    // cerrado). Playwright entonces espera eternamente a que sea visible.
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL(/\/libros\/[^/]+$/);

    await visibilidadPorDefecto('public');

    // El publico entra como LEIDO con resena, para que haya a la vez evento
    // de lectura en Descubrir y resena en la ficha.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', PUBLICO);
    await page.fill('#autor', 'Autora de prueba');
    await page.check('input[name="estado"][value="leido"]');
    await page.click('form button[type="submit"]:visible');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/);
    await page.click('label:has-text("4,0 de 5 estrellas")');
    await page.fill('textarea[name="review"]', RESENA);
    await page.click('button:has-text("Guardar lectura")');
    // SIN `/leido` AL FINAL, que es lo que hay que exigir: `waitForURL` con
    // un patron que case la URL en la que ya estas resuelve al instante
    // (CLAUDE.md §4.23), y la prueba se llevaba la URL del formulario como
    // si fuera la de la ficha — y luego no encontraba las resenas, claro.
    await page.waitForURL(/\/libros\/[^/]+$/);
    const urlPublico = page.url();
    await salir();

    // --- El miron, que NO la sigue ----------------------------------------
    await registrar(page, BASE, {
      username: MIRON,
      email: `${MIRON}@gmail.com`,
      password,
    });

    // 1. "Siguiendo" esta vacia: no sigue a nadie. Esto es lo que hasta la
    //    apertura era TODO lo que habia.
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    comprobar(!(await texto()).includes(PUBLICO), 'en "Siguiendo" no sale lo de quien no sigues');
    await shot('s65-1-siguiendo-vacio');

    // ...y en "Descubrir" si, porque es publico.
    await page.goto(`${BASE}/actividad?tab=descubrir`, { waitUntil: 'networkidle' });
    await tarjeta(PUBLICO).waitFor({ timeout: 20000 });
    comprobar(true, 'en "Descubrir" sale lo publico de un desconocido');
    comprobar((await texto()).includes(RESENA), 'y con su resena');
    comprobar(!(await texto()).includes(PRIVADO), 'lo privado NO se cuela en Descubrir');
    await shot('s65-2-descubrir');

    // 2. Se puede reaccionar: es donde la apertura amplia quien ESCRIBE.
    //    El boton no lleva texto (es un icono), asi que se busca por su
    //    etiqueta accesible.
    const like = () => tarjeta(PUBLICO).getByRole('button', { name: /me gusta/i }).first();
    await like().click();
    await page.waitForTimeout(1500);
    // Se recarga a proposito: `Reacciones` la pinta al instante antes de que
    // conteste el servidor, asi que sin recargar esto mediria el optimismo
    // del cliente y no lo que quedo escrito.
    await page.reload({ waitUntil: 'networkidle' });
    const marcada = await like().getAttribute('aria-pressed');
    comprobar(marcada === 'true', 'la reaccion de un desconocido se guarda de verdad');

    // Y comentar. NOMBRE EXACTO: `has-text` va por substring, y ya mordio en
    // smoke54 con un libro que se llamaba "Hilo de comentarios ...".
    await tarjeta(PUBLICO).getByRole('button', { name: 'Comentar', exact: true }).click();
    await tarjeta(PUBLICO).locator('textarea').first().fill(COMENTARIO);
    await tarjeta(PUBLICO).getByRole('button', { name: 'Publicar', exact: true }).click();
    await page.waitForSelector(`text=${COMENTARIO}`, { timeout: 20000 });
    await page.reload({ waitUntil: 'networkidle' });
    comprobar(
      (await texto()).includes(COMENTARIO),
      'el comentario de un desconocido se guarda de verdad'
    );
    await shot('s65-3-reaccion-y-comentario');

    // 3. "Lo que dicen otros lectores", en la ficha del libro.
    await page.goto(urlPublico, { waitUntil: 'networkidle' });
    const enFicha = await texto();
    comprobar(
      enFicha.includes('Lo que dicen otros lectores'),
      'la ficha trae "Lo que dicen otros lectores"'
    );
    comprobar(enFicha.includes(RESENA), 'y dentro, la resena entera de alguien a quien no sigues');
    comprobar(enFicha.includes(AUTORA), 'firmada con su nombre, no con "alguien"');
    await shot('s65-4-resenas-en-la-ficha');

    // 4. Su perfil se abre y se le ve la biblioteca: es publico.
    await page.goto(`${BASE}/perfil/${AUTORA}`, { waitUntil: 'networkidle' });
    const enPerfil = await texto();
    comprobar(enPerfil.includes(PUBLICO), 'el perfil publico ensena su biblioteca');
    comprobar(!enPerfil.includes(PRIVADO), 'y lo privado sigue sin verse');
    await shot('s65-5-perfil-publico');

    comprobar(errores.length === 0, `sin errores de pagina (${errores.join(' | ')})`);
  } catch (e) {
    fallos.push(e.message);
    console.log('EXCEPCION:', e.message);
    await shot('s65-ERROR');
  }

  await browser.close();
  console.log(fallos.length === 0 ? '\nsmoke65 OK' : `\nsmoke65 FALLA: ${fallos.join(' · ')}`);
  console.log(`autora: ${AUTORA} | miron: ${MIRON}`);
  process.exit(fallos.length === 0 ? 0 : 1);
})();
