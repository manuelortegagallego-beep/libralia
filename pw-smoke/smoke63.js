// smoke63: "Lo más leído en Libbook" (31-12-2026, CLAUDE.md §4.23).
//
// Lo que vigila:
//   1. Con la biblioteca VACÍA, /biblioteca pinta la sección con sus libros
//      debajo del estado vacío, en vez de dejar dos botones y un hueco.
//   2. Inicio la pinta también para quien acaba de llegar (<10 libros y <10
//      contactos), y desde ahí se guarda un libro DE UN TOQUE.
//   3. En cuanto la biblioteca deja de estar vacía, la sección DESAPARECE de
//      /biblioteca: ahí ya no falta qué leer, falta un libro en esa lista.
//
// Lo que NO prueba: que el recuento sea el correcto —eso lo vigilan los
// casos 174-177 de la suite pgTAP, que es donde se decide— ni el corte de
// los 10 libros en Inicio, que pediría dar de alta diez.
require('./marcar-al-salir');
const { chromium } = require('playwright');
const { pulsarEnLibro } = require('./accion-de-libro');
const { registrar } = require('./registrar');

const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const USUARIO = `masleido_${rand}`.slice(0, 30);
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

  try {
    await registrar(page, BASE, {
      username: USUARIO,
      email: `${USUARIO}@test.libbook.app`,
      password,
    });

    // 1. Biblioteca vacía
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    let texto = await page.locator('body').innerText();
    comprobar(/Lo más leído en Libbook/.test(texto), '1. la biblioteca vacía ofrece lo más leído');
    const tarjetas = await page.locator('section:has(h2:text("Lo más leído en Libbook")) li').count();
    comprobar(tarjetas > 0, `2. y trae libros de verdad (${tarjetas})`);
    await shot('smoke63-biblioteca-vacia');

    // 2. Inicio, recién llegado
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    texto = await page.locator('body').innerText();
    comprobar(/Lo más leído en Libbook/.test(texto), '3. Inicio la pinta a quien acaba de llegar');

    // Guardar uno de un toque desde el carrusel de Inicio.
    const seccion = page.locator('section:has(h2:text("Lo más leído en Libbook"))');
    const primera = seccion.locator('li').first();
    // El título se lee ANTES de abrir el modal: una vez abierto, el <dialog>
    // vive dentro del mismo <li> y su texto se cuela en el del elemento.
    const titulo = (await primera.innerText()).split('\n')[0].trim();
    // POR `pulsarEnLibro` Y NO A MANO (02-01-2027). Esperar "el primer POST
    // que vuelva" NO VALE y aqui daba un rojo engañoso: al abrirse, el modal
    // dispara `obtenerSinopsis`, que es OTRA accion de servidor con el mismo
    // metodo y la misma URL, asi que la espera casaba con ella y la prueba
    // seguia sin que se hubiera guardado nada. El helper apunta las
    // peticiones que ya estaban en vuelo y las descarta.
    //
    // El sintoma era ademas de los que despistan: el caso 5 pasaba igual,
    // porque el titulo que buscaba seguia en pantalla... dentro de la propia
    // seccion "Lo más leído", que es justo lo que el caso 6 dice que ya no
    // deberia estar.
    await pulsarEnLibro(page, primera, 'Lo he leído');
    comprobar(true, `4. guardado de un toque: «${titulo}»`);

    await page.goto(`${BASE}/biblioteca?estado=lecturas`, { waitUntil: 'networkidle' });
    texto = await page.locator('body').innerText();
    comprobar(texto.includes(titulo.slice(0, 18)), '5. el libro está en Mis lecturas');
    comprobar(
      !/Lo más leído en Libbook/.test(texto),
      '6. y la sección ya no se pinta: la biblioteca ha dejado de estar vacía'
    );
    await shot('smoke63-biblioteca-con-uno');

    comprobar(errores.length === 0, `7. sin errores de JavaScript (${errores.join(' | ')})`);
  } catch (e) {
    fallos.push(`excepción: ${e.message}`);
    console.log('MAL  excepción:', e.message);
    await shot('smoke63-error');
  }

  await browser.close();
  console.log(fallos.length === 0 ? '\nsmoke63 OK' : `\nsmoke63 FALLA: ${fallos.length}`);
  process.exit(fallos.length === 0 ? 1 - 1 : 1);
})();
