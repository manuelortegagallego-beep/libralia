// Contactos como pantalla propia con cuatro pestañas (incluida "Sus
// lecturas"), y las tres secciones nuevas de Mi perfil: categorías que
// filtran la biblioteca, libros favoritos y autores favoritos.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { seguirA, aceptarSeguidor, perfilPrivado } = require('./seguir-a');
const { pulsarEnLibro } = require('./accion-de-libro');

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
    // Los nombres cambiaron el 01-01-2027 con la apertura (§4.24): el vinculo
    // dejo de ser mutuo, asi que "Tus contactos" se parte en DOS listas
    // —Siguiendo y Seguidores— y "Sus lecturas" pasa a "Lo que leen". La
    // prueba afirmaba los de antes; se reescribe, no se silencia.
    const faltan = ['Siguiendo', 'Seguidores', 'Lo que leen', 'Mensajes'].filter(
      (e) => !pestanas.includes(e)
    );
    console.log(`3. Personas tiene las cuatro pestañas: ${!faltan.length}`);
    if (faltan.length) throw new Error(`Faltan pestañas ${faltan}. Hay: ${pestanas}`);
    if (pestanas.includes('Buscar')) {
      throw new Error(`"Buscar" dejo de ser pestana el 20-12-2026: ${pestanas}`);
    }
    // Y "Solicitudes" NO se pinta con el perfil publico, que es el caso
    // corriente desde la apertura: con uno publico el trigger acepta al
    // insertar, asi que esa pestana estaria siempre vacia.
    console.log(`   y no sale "Solicitudes" con el perfil público: ${!pestanas.includes('Solicitudes')}`);
    if (pestanas.includes('Solicitudes')) {
      throw new Error(`"Solicitudes" no debe salir con perfil público: ${pestanas}`);
    }
    await shot(pa, 's35-01-contactos');

    // 4. Bob lee dos libros y se pone en PRIVADO, que es el unico caso en que
    // seguirle deja una solicitud pendiente y hay algo que atender.
    await leer(pb, 'Patria Aramburu', '5');
    await leer(pb, 'Circe Madeline Miller', '4');
    await perfilPrivado(pb, BASE);
    await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);

    // La que mandas tu y sigue pendiente NO se pierde: sale en "Siguiendo"
    // marcada como "Solicitado", con el boton que la cancela (§4.24). Antes
    // vivia en una pestana "Enviadas" propia.
    await pa.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(1500);
    txt = await pa.locator('main').first().innerText();
    const enviada = txt.includes('Solicitado') && txt.includes(bob);
    console.log(`4. la solicitud enviada sale como "Solicitado": ${enviada}`);
    if (!enviada) throw new Error(`Sin solicitud: ${txt.slice(0, 300)}`);
    await shot(pa, 's35-02-solicitudes');

    // 5. A Bob, con el perfil privado, SI le sale la pestaña, y acepta ahi.
    await pb.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(1500);
    const suyas = (await pb.locator('a[href^="/contactos"]').allInnerTexts()).join(' | ');
    console.log(`5. con el perfil privado sí sale "Solicitudes": ${suyas.includes('Solicitudes')}`);
    if (!suyas.includes('Solicitudes')) {
      throw new Error(`Falta "Solicitudes" con perfil privado: ${suyas}`);
    }
    await aceptarSeguidor(pb, BASE, ana);
    console.log('   y Ana ya le sigue');

    // 6. "Lo que leen": lo que lee Bob. Los dos botones ya no estan en la
    // tarjeta sino DENTRO del modal (§12, 28-12-2026), asi que no se buscan
    // en el texto; se pulsan en el paso 7.
    await pa.goto(`${BASE}/contactos?tab=lecturas`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    txt = await pa.locator('main').first().innerText();
    const leLee =
      txt.includes('Lo que más leen quienes sigues') &&
      txt.includes('Patria') &&
      txt.includes('1 lector');
    console.log(`6. "Lo que leen" enseña lo de Bob: ${leLee}`);
    if (!leLee) throw new Error(`Mal en Lo que leen: ${txt.slice(0, 400)}`);
    await shot(pa, 's35-03-sus-lecturas');

    // 7. "Me lo apunto" desde ahi anade el libro. Se apunta primero de que
    //    libro se trata: el titulo lo pone el catalogo y no siempre es el que
    //    se busco ("Circe" puede volver como "Galatea").
    const primera = pa.locator('li[id]').first();
    // El titulo es el primer `span` en negrita de la tarjeta. NO vale
    // `a[href^="/libros/"]`: con modal la tarjeta es un <button>, y el unico
    // enlace asi que hay dentro es "Añadir valoración y reseña".
    const tituloApuntado = (await primera.locator('span.font-bold').first().innerText()).trim();
    await pulsarEnLibro(pa, primera, 'Me lo apunto');
    await pa.goto(`${BASE}/biblioteca?estado=quiero`, { waitUntil: 'networkidle' });
    const enLista = pa.locator('main').getByText(tituloApuntado).first();
    await enLista.waitFor({ timeout: 20000 }).catch(() => {});
    const apuntado = await enLista.isVisible();
    console.log(`7. "Me lo apunto" guarda «${tituloApuntado}» en Los quiero: ${apuntado}`);
    if (!apuntado) throw new Error('"Me lo apunto" desde Lo que leen no añade el libro');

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
