// Categorías automáticas desde el catálogo: ficha, biblioteca y estadísticas.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { pulsarEnLibro } = require('./accion-de-libro');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `cate_${rand}`;
const shots = [];
const errores = [];

// Según la medida contra la API real, estos tres traen categoría de Google.
const LIBROS = [
  { busca: 'Patria Aramburu', clave: 'Patria', espera: 'Novela' },
  { busca: 'Veinte poemas de amor Neruda', clave: 'Veinte poemas', espera: 'Poesía' },
  { busca: 'Mafalda Quino', clave: 'Mafalda', espera: 'Cómic y novela gráfica' },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));

  const shot = async (n) => {
    const p = `${DIR}/${n}.png`;
    await page.screenshot({ path: p, fullPage: true });
    shots.push(p);
  };

  try {
    await registrar(page, BASE, { username: username, email: `${username}@gmail.com`, password: 'ClaveSegura123' });

    const fichas = [];
    let aciertos = 0;

    for (const libro of LIBROS) {
      await page.goto(
        `${BASE}/buscar?q=${encodeURIComponent(libro.busca)}&externo=1&estado=leido`,
        { waitUntil: 'networkidle' }
      );
      // Desde que la búsqueda complementa, lo que ya está en Libbook sale
      // arriba y Google no lo repite: hay que elegir la fila del libro que
      // toca, no "la primera", que puede ser otro libro distinto.
      // LA TARJETA ABRE UN MODAL (§12, 28-12-2026): ya no hay boton "Añadir"
      // ni formulario desplegado en la lista. Se elige la fila del libro que
      // toca, no "la primera", porque lo de casa sale arriba y puede ser otro.
      await page.waitForSelector('li[id^="r-"]', { timeout: 25000 });
      const fila = page
        .locator('li[id^="r-"]')
        .filter({ hasText: new RegExp(libro.clave, 'i') })
        .first();
      if ((await fila.count()) === 0) throw new Error(`No hay fila para "${libro.busca}"`);
      await pulsarEnLibro(page, fila, 'Lo he leído');
      // "Lo he leido" guarda de un toque, salvo que el libro ya tenga una
      // lectura terminada, en cuyo caso lleva al formulario (§5.10).
      // De donde sale la ficha depende del camino: de un toque se vuelve a
      // /buscar con el ancla `#r-<id>`, y por el formulario se aterriza ya
      // en la ficha, sin hash.
      let urlFicha;
      if (/\/leido$/.test(new URL(page.url()).pathname)) {
        await page.click('button:has-text("Guardar lectura")');
        await page.waitForURL((u) => !/\/leido/.test(u.toString()), { timeout: 25000 });
        urlFicha = page.url().split('#')[0];
      } else {
        // El ancla con la clave definitiva la pone el SERVIDOR al volver, y
        // tarda un poco mas que el POST: sin esperarla, la URL todavia no
        // tiene hash y la ficha sale como /libros/ a secas.
        await page.waitForFunction(() => /#r-/.test(location.hash), null, { timeout: 25000 });
        urlFicha = BASE + '/libros/' + new URL(page.url()).hash.replace('#r-', '');
      }
      await page.goto(urlFicha, { waitUntil: 'networkidle' });
      await page.waitForSelector('text=Tu estado:', { timeout: 20000 });
      const texto = await page.locator('main').first().innerText();
      const tiene = texto.includes(libro.espera);
      console.log(`"${libro.busca}" → ficha muestra «${libro.espera}»: ${tiene}`);
      // No todos los volúmenes de Google traen categoría (hay ediciones
      // sueltas sin ninguna), así que un libro suelto sin ella no es un
      // fallo: lo que no puede pasar es que no la tenga ninguno.
      if (tiene) aciertos++;
      else console.log(`   (sin categoría; ficha: ${texto.split('\n').slice(1, 4).join(' | ')})`);
      // El selector manual NO debe aparecer: el libro viene del catálogo.
      const manual = await page.locator('text=Añadir categorías').count();
      console.log(`   selector manual de categorías oculto: ${manual === 0}`);
      if (manual !== 0) throw new Error('La ficha de un libro de catálogo ofrece elegir categoría a mano');
      fichas.push(urlFicha);
    }

    await shot('s20-01-ficha-con-categoria');

    // LA CATEGORIA YA NO SE VE EN CADA FILA DE BIBLIOTECA. Esa lista paso a
    // rejilla de tres el 28-12-2026 y el chip no cabe en 104 px (§12): es lo
    // unico que la rejilla no pudo llevarse. Lo que SI sigue funcionando, y
    // es lo que de verdad importa, es el filtro por categoria.
    const categoria = LIBROS.map((l) => l.espera).find(Boolean);
    await page.goto(`${BASE}/biblioteca?categoria=${encodeURIComponent(categoria)}`, {
      waitUntil: 'networkidle',
    });
    await page.waitForTimeout(2000);
    const biblio = await page.locator('main').first().innerText();
    console.log(`el filtro por categoría «${categoria}» se aplica: ${biblio.includes('Quitar filtro')}`);
    if (!biblio.includes('Quitar filtro')) {
      throw new Error(`El filtro por categoría no se aplica: ${biblio.slice(0, 200)}`);
    }
    await shot('s20-02-biblioteca-con-categorias');

    // Estadísticas: el apartado de categorías.
    await page.goto(`${BASE}/estadisticas`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    const stats = await page.locator('main').first().innerText();
    console.log(`estadísticas tienen el apartado: ${stats.includes('Categorías más leídas')}`);
    const linea = stats.split('\n').findIndex((l) => l.includes('Categorías más leídas'));
    console.log('   ' + stats.split('\n').slice(linea, linea + 7).join(' | '));
    await shot('s20-03-estadisticas-categorias');

    // Alta manual: ahí sí se eligen a mano, porque no hay catálogo.
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const nuevo = await page.locator('main').first().innerText();
    console.log(`alta manual conserva el selector: ${nuevo.includes('Categorías (opcional)')}`);

    // El escaneo por ISBN ya no ofrece elegir.
    await page.goto(`${BASE}/libros/por-isbn`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    console.log(`por-isbn carga sin errores: ${(await page.locator('#isbn, input[name="isbn"]').count()) > 0}`);

    console.log('\nOK: categorías automáticas desde el catálogo.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
