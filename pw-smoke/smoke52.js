// "Recomendado para ti" en Mi perfil (18-12-2026).
//
// Sugerencias sacadas de tu propia biblioteca y del catálogo que ya tenemos:
// cero IA y cero llamadas externas. Lo que de verdad vigila esta prueba es
// la DEDUPLICACIÓN POR TÍTULO, que no es un detalle: el catálogo guarda la
// misma obra escrita de varias formas ("Un mundo sin fin" y "Un mundo sin
// fin / World Without End"), y sin cortar el título por " / ", " -- ", ": "
// y " (" la sección recomienda a la gente el libro que acaba de leer. Medido
// sobre datos reales antes de construirlo.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { pulsarEnLibro } = require('./accion-de-libro');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const usuario = `sug_${rand}`;
const RUIDO = /Failed to execute 'measure' on 'Performance'/;

// Misma regla que src/lib/sugerencias.ts: si cambia allí, cambia aquí.
const CORTES = [' / ', ' -- ', ': ', ' ('];
function clave(t) {
  let s = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const c of CORTES) {
    const i = s.indexOf(c);
    if (i > 0) s = s.slice(0, i);
  }
  return s.replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim();
}

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await c.newPage();
  const shots = [];
  const errores = [];
  page.on('console', (m) => m.type() === 'error' && !RUIDO.test(m.text()) && errores.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errores.push(String(e)));
  const shot = async (n) => {
    const r = `${DIR}/${n}.png`;
    await page.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };

  try {
    await registrar(page, BASE, { username: usuario, email: `${usuario}@gmail.com`, password: 'ClaveSegura123' });
    console.log('1. cuenta creada');

    // Recién llegado: sin libros no hay nada que sugerir, y la sección no
    // se pinta (un titular sobre un hueco es peor que nada).
    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    if ((await page.innerText('body')).includes('Recomendado para ti')) {
      throw new Error('1. "Recomendado para ti" sale con la biblioteca vacía');
    }
    console.log('2. con la biblioteca vacía no se pinta');

    // Un libro de un autor del que el catálogo tiene más títulos.
    const fichaFollett = await anadirDesdeBuscar(page, BASE, 'Ken Follett', 'leido', {
      estrellas: '5,0 de 5 estrellas',
    });
    await page.goto(fichaFollett, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Tu estado:', { timeout: 25000 });
    const mio = (await page.innerText('h1')).trim();
    console.log('3. añadido como leído:', mio);

    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h2:has-text("Recomendado para ti")', { timeout: 20000 });
    await shot('52-1-quiza-te-interese');

    const seccion = page.locator('section:has(h2:has-text("Recomendado para ti"))');
    const filas = seccion.locator('li');
    const n = await filas.count();
    if (n === 0) throw new Error('2. La sección sale vacía');
    if (n > 5) throw new Error(`3. Se enseñan ${n} sugerencias; el tope son 5`);

    const mioClave = clave(mio);
    const claves = [];
    for (let i = 0; i < n; i++) {
      // El titulo es el primer `span` en negrita de la tarjeta. Era un `p`
      // hasta que estas secciones pasaron a rejilla (28-12-2026): dentro de
      // un <button> no cabe un <p>, seria HTML invalido (§12). Con el
      // selector viejo se leia OTRO texto —el autor— y la prueba cantaba
      // "sugerencia repetida" sobre dos libros distintos del mismo autor.
      const titulo = (await filas.nth(i).locator('span.font-bold').first().innerText()).trim();
      const k = clave(titulo);
      // El título puede venir recortado con "…" en pantalla: se compara por
      // prefijo, que para esto basta.
      if (k && (mioClave.startsWith(k.replace(/…$/, '')) || k.startsWith(mioClave))) {
        throw new Error(`4. Se sugiere el libro que acabo de leer: "${titulo}" vs "${mio}"`);
      }
      if (claves.includes(k)) {
        throw new Error(`5. Sugerencia repetida: "${titulo}"`);
      }
      claves.push(k);
    }
    console.log(`4. ${n} sugerencias, ninguna repetida y ninguna es el libro ya leído`);

    const texto = await seccion.innerText();
    if (!texto.includes('Más de ')) {
      throw new Error('6. Las sugerencias no dicen por qué se sugieren');
    }
    // "Me lo apunto" ya no esta en el texto de la seccion: vive DENTRO del
    // modal del libro (§12, 28-12-2026). Asi que no se busca la palabra, se
    // pulsa, que ademas prueba mas.
    const primera = filas.first();
    const tituloApuntado = (await primera.locator('span.font-bold').first().innerText()).trim();
    await pulsarEnLibro(page, primera, 'Me lo apunto');

    await page.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    const guardada = page.locator('main').getByText(tituloApuntado).first();
    await guardada.waitFor({ timeout: 20000 }).catch(() => {});
    if (!(await guardada.isVisible())) {
      throw new Error('8. "Me lo apunto" desde una sugerencia no guardó nada');
    }
    console.log('5. "Me lo apunto" desde una sugerencia funciona');

    console.log('OK smoke52: sugerencias desde la propia biblioteca, sin IA ni llamadas externas.');
    console.log('usuario:', usuario);
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores, null, 2));
  } catch (e) {
    console.log('FALLO:', e.message);
    await shot('ERROR52');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
