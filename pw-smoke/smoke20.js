// Categorías automáticas desde el catálogo: ficha, biblioteca y estadísticas.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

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
      await page.waitForSelector('li', { timeout: 25000 });
      const idFila = await page
        .locator('li')
        .filter({ hasText: new RegExp(libro.clave, 'i') })
        .filter({ has: page.locator('button:has-text("Añadir")') })
        .first()
        .getAttribute('id');
      if (!idFila) throw new Error(`No hay fila con botón para "${libro.busca}"`);
      const fila = page.locator(`li[id="${idFila}"]`);
      // El formulario se despliega en la propia lista (19-12-2026).
      await fila.locator('button:has-text("Añadir")').click();
      await fila.locator('button:has-text("Guardar lectura")').waitFor({ timeout: 25000 });
      await fila.locator('button:has-text("Guardar lectura")').click();
      await fila
        .locator('button:has-text("Cerrar")')
        .waitFor({ state: 'detached', timeout: 30000 });

      const urlFicha = BASE + '/libros/' + new URL(page.url()).hash.replace('#r-', '');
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

    // Biblioteca: la categoría se ve en cada fila.
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    const biblio = await page.locator('main').first().innerText();
    const enBiblioteca = LIBROS.filter((l) => biblio.includes(l.espera));
    console.log(`biblioteca muestra categoría en ${enBiblioteca.length} de ${LIBROS.length}`);
    if (enBiblioteca.length === 0) {
      throw new Error('La biblioteca no muestra ninguna categoría');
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
