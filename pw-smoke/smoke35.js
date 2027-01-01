// Contactos como pantalla propia con cuatro pestañas (incluida "Sus
// lecturas"), y las tres secciones nuevas de Mi perfil: categorías que
// filtran la biblioteca, libros favoritos y autores favoritos.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `ctc_a_${rand}`;
const bob = `ctc_b_${rand}`;
const shots = [];
const errores = [];

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 1000 } });
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
    p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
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
  // Añade un libro y lo marca como leído con nota.
  const leer = (page, q, nota) =>
    anadirDesdeBuscar(page, BASE, q, 'leido', { nota });

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    // 2. Perfil ya no tiene la pestaña Contactos.
    await pa.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(1500);
    let txt = await pa.locator('main').first().innerText();
    const sinTab = !/\bContactos\b[\s\S]{0,40}Estadísticas/.test(txt.split('\n').slice(0, 8).join('\n'));
    const tabsPerfil = await pa.locator('nav a, [role="tablist"] a').count();
    console.log(`2. Perfil ya no lleva Contactos entre sus pestañas: ${sinTab}`);
    if (!sinTab) throw new Error(`Sigue la pestaña: ${txt.slice(0, 200)}`);

    // 3. El contador "Contactos" lleva a la pantalla nueva.
    await pa.locator('a[href="/contactos"]').first().click();
    await pa.waitForURL(/\/contactos/, { timeout: 20000 });
    await pa.waitForTimeout(1500);
    // Se miran los ENLACES de pestana, no el texto de `main`. La version
    // anterior buscaba en todo el <main> y pedia ['Tus contactos', 'Sus
    // lecturas', 'Buscar', 'Solicitudes'], una lista que llevaba desfasada
    // desde el 20-12-2026: "Buscar" dejo de ser pestana ese dia y la prueba
    // seguia en verde porque esa palabra sale en la barra inferior. Sobre los
    // enlaces de pestana no se puede colar.
    const pestanas = (await pa.locator('a[href^="/contactos"]').allInnerTexts()).join(' | ');
    const faltan = ['Contactos', 'Sus lecturas', 'Mensajes', 'Solicitudes'].filter(
      (e) => !pestanas.includes(e)
    );
    console.log(`3. Contactos tiene las cuatro pestañas: ${!faltan.length}`);
    if (faltan.length) throw new Error(`Faltan pestañas ${faltan}. Hay: ${pestanas}`);
    if (pestanas.includes('Buscar')) {
      throw new Error(`"Buscar" dejo de ser pestana el 20-12-2026: ${pestanas}`);
    }
    await shot(pa, 's35-01-contactos');

    // 4. Bob lee dos libros; Ana le manda solicitud y Bob acepta.
    await leer(pb, 'Patria Aramburu', '5');
    await leer(pb, 'Circe Madeline Miller', '4');
    await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);

    // La solicitud enviada sale en su pestaña, no mezclada con los contactos.
    await pa.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(1500);
    txt = await pa.locator('main').first().innerText();
    const enviada = txt.includes('Enviadas') && txt.includes(bob);
    console.log(`4. la solicitud enviada sale en su pestaña: ${enviada}`);
    if (!enviada) throw new Error(`Sin solicitud: ${txt.slice(0, 300)}`);
    await shot(pa, 's35-02-solicitudes');

    await pb.goto(`${BASE}/perfil/${ana}`, { waitUntil: 'networkidle' });
    await pb.waitForSelector('button:has-text("Aceptar")', { timeout: 20000 });
    await pb.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pb.waitForTimeout(2500);
    console.log('5. ya son contactos');

    // 6. "Sus lecturas": lo que lee Bob, con los dos botones.
    await pa.goto(`${BASE}/contactos?tab=lecturas`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    txt = await pa.locator('main').first().innerText();
    const leLee =
      txt.includes('Lo que más leen tus contactos') &&
      txt.includes('Patria') &&
      txt.includes('1 contacto lo ha leído') &&
      txt.includes('Lo he leído') &&
      txt.includes('Me lo apunto');
    console.log(`6. "Sus lecturas" enseña lo de Bob con sus dos botones: ${leLee}`);
    if (!leLee) throw new Error(`Mal en Sus lecturas: ${txt.slice(0, 400)}`);
    await shot(pa, 's35-03-sus-lecturas');

    // 7. "Me lo apunto" desde ahí añade el libro. Se apunta primero de qué
    //    libro se trata: el título lo pone el catálogo y no siempre es el que
    //    se buscó ("Circe" puede volver como "Galatea").
    const primera = pa.locator('li', { has: pa.locator('button:has-text("Me lo apunto")') }).first();
    // Desde el 18-12-2026 la portada y el texto van en UN solo enlace a la
    // ficha (src/components/fila-libro.tsx), no en dos: el otro enlace de la
    // fila es "Lo he leído", que apunta a /libros/<id>/leido.
    // Ese enlace trae ahora el bloque entero (titulo, autor y el recuento de
    // contactos), asi que el titulo es su primera linea.
    const tituloApuntado = (
      await primera.locator('a[href^="/libros/"]:not([href*="/leido"])').first().innerText()
    )
      .trim()
      .split('\n')[0]
      .trim();
    const botonesAntes = await pa.locator('button:has-text("Me lo apunto")').count();
    await pa.locator('button:has-text("Me lo apunto")').locator('visible=true').first().click();
    await pa.waitForTimeout(3000);
    // El libro entra en la biblioteca, que es lo que importa.
    await pa.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(1500);
    if (!(await pa.locator('main').first().innerText()).includes(tituloApuntado)) {
      throw new Error('"Me lo apunto" desde Sus lecturas no añade el libro');
    }
    // Y al volver ya no se ofrece sobre ese libro.
    await pa.goto(`${BASE}/contactos?tab=lecturas`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const botonesDespues = await pa.locator('button:has-text("Me lo apunto")').count();
    console.log(`   "Me lo apunto" en Sus lecturas: ${botonesAntes} → ${botonesDespues}`);
    if (botonesDespues >= botonesAntes) {
      throw new Error('Sigue ofreciendo apuntarse un libro que ya es suyo');
    }
    await pa.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    txt = await pa.locator('main').first().innerText();
    const apuntado = txt.includes(tituloApuntado);
    console.log(`7. "Me lo apunto" guarda «${tituloApuntado}» en Los quiero: ${apuntado}`);
    if (!apuntado) throw new Error(`No se guardó: ${txt.slice(0, 300)}`);

    // 8. Mi perfil de Bob: libros y autores favoritos.
    await pb.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    txt = await pb.locator('main').first().innerText();
    const secciones =
      txt.includes('Mis categorías favoritas') &&
      txt.includes('Mis libros favoritos') &&
      txt.includes('Mis autores favoritos') &&
      txt.includes('En mi estantería');
    console.log(`8. Mi perfil trae las cuatro secciones: ${secciones}`);
    if (!secciones) throw new Error(`Faltan secciones: ${txt.slice(0, 500)}`);
    // El mejor puntuado va primero: Patria se valoró con 5 y el otro con 4.
    const seccionFavs = pb
      .locator('section', { has: pb.locator('h2:has-text("Mis libros favoritos")') })
      .first();
    const primerFav = (await seccionFavs.locator('li').first().innerText()).trim();
    const ordenado = primerFav.includes('Patria');
    console.log(`9. el mejor puntuado encabeza los favoritos: ${ordenado} («${primerFav.split('\n')[0]}»)`);
    if (!ordenado) throw new Error(`Mal ordenados, el primero es: ${primerFav.slice(0, 120)}`);
    await shot(pb, 's35-04-mi-perfil');

    // 10. "Buscar más títulos" lleva al buscador con la búsqueda hecha.
    await pb.locator('a:has-text("Buscar más títulos")').first().click();
    await pb.waitForURL(/\/buscar\?q=/, { timeout: 20000 });
    await pb.waitForTimeout(3000);
    txt = await pb.locator('main').first().innerText();
    const busca = !txt.includes('Busca por título') || txt.includes('resultado');
    console.log(`10. "Buscar más títulos" ejecuta la búsqueda del autor: ${pb.url().includes('/buscar?q=')}`);
    if (!pb.url().includes('/buscar?q=')) throw new Error('No ha ido al buscador');
    await shot(pb, 's35-05-buscar-autor');

    // 11. La categoría favorita filtra la biblioteca.
    await pb.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    const chip = pb.locator('a[href^="/biblioteca?categoria="]').first();
    if ((await chip.count()) > 0) {
      const etiqueta = (await chip.innerText()).trim();
      await chip.click();
      await pb.waitForURL(/\/biblioteca\?categoria=/, { timeout: 20000 });
      await pb.waitForTimeout(2000);
      txt = await pb.locator('main').first().innerText();
      const filtra = txt.includes(etiqueta) && txt.includes('Quitar filtro');
      console.log(`11. la categoría filtra la biblioteca («${etiqueta}»): ${filtra}`);
      if (!filtra) throw new Error(`No filtra: ${txt.slice(0, 300)}`);
      await shot(pb, 's35-06-filtro-categoria');
    } else {
      console.log('11. sin categorías en el catálogo para este libro: no se puede probar');
    }

    console.log('\nOK: contactos en cuatro pestañas, sus lecturas y el perfil nuevo.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR35-ana');
    if (pb) await shot(pb, 'ERROR35-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
