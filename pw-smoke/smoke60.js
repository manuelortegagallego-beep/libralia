// smoke60: añadir un libro DE UN TOQUE (31-12-2026, CLAUDE.md §4.23).
//
// Lo que vigila:
//   1. Desde el modal de un resultado de búsqueda, "Lo he leído" guarda sin
//      pasar por ningún formulario, y el libro aparece en "Mis lecturas".
//   2. "Lo tengo pendiente" y "Me lo apunto" hacen lo propio en sus dos
//      pestañas, que es lo que distingue wishlist de pendiente (§3).
//   3. "Lo estoy leyendo" lo saca en "Estás leyendo" de Inicio, y desde ahí
//      "Lo he terminado" lo cierra TAMBIÉN de un toque y con la fecha de
//      hoy, que es la excepción del 17-12-2026 a "sin fecha" (§5.7).
//   4. El formulario sigue estando, degradado a "Añadir valoración y
//      reseña": lo que se ha quitado es la obligación, no la pantalla.
//
// Lo que NO prueba, y conviene saberlo: la rama de la RELECTURA. Para
// alcanzarla por la interfaz haría falta un modal que ofreciera "Lo he
// leído" sobre un libro que ya tienes leído, y las listas no lo ofrecen
// —comprueban antes si es tuyo—. Es defensa en profundidad dentro de
// `marcarLeidoRapido`, y el aviso en sí lo vigila smoke... el formulario de
// /libros/[id]/leido, que no ha cambiado.
require('./marcar-al-salir');
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const { readFileSync } = require('fs');

const env = Object.fromEntries(
  readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const USUARIO = `toque_${rand}`;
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

  // Abre el modal del primer resultado de una búsqueda y pulsa un botón.
  // Devuelve el título del libro, que es lo que luego hay que buscar en la
  // biblioteca: con el desempate del buscador (§5.2) no se puede dar por
  // supuesto cuál gana.
  async function desdeBusqueda(q, boton) {
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent(q)}`, {
      waitUntil: 'networkidle',
    });
    const tarjeta = page.locator('li:has(button) button').first();
    const titulo = (await tarjeta.innerText()).split('\n')[0].trim();
    await tarjeta.click();
    await page.waitForSelector('dialog[open]');
    // NO vale `waitForURL(/\/buscar/)`: ya estamos en /buscar, así que
    // resuelve al instante y la prueba sigue antes de que la acción haya
    // guardado nada. Se espera a que la navegación de vuelta termine.
    // La señal de que la acción ha terminado es el ancla que pone el
    // servidor al volver (`#r-<workId>`), no `networkidle`: ahí todavía no
    // ha empezado nada. Y `waitForURL(/\/buscar/)` no vale, porque ya
    // estamos en /buscar y resolvería al instante.
    await page.click(`dialog button:has-text("${boton}")`);
    await page.waitForURL(/#r-/, { timeout: 45000 });
    await page.waitForLoadState('networkidle');
    return titulo;
  }

  // Se compara con el texto de la página y NO con un selector `text=`: los
  // títulos de Google llevan paréntesis y dos puntos, y un `(` sin cerrar
  // rompe el parser de selectores de Playwright en silencio —da cero
  // coincidencias sobre una página que sí tiene el libro—.
  const hayEn = async (pestana, titulo) => {
    await page.goto(`${BASE}/biblioteca?estado=${pestana}`, { waitUntil: 'networkidle' });
    return (await page.locator('body').innerText()).includes(titulo.slice(0, 20));
  };

  const userId = await registrar(page, BASE, {
    username: USUARIO,
    email: `${USUARIO}@gmail.com`,
    password,
  });

  // 1. Leído de un toque.
  const leido = await desdeBusqueda('Patria Aramburu', 'Lo he leído');
  await shot('s60-leido');
  comprobar(await hayEn('lecturas', leido), `«${leido}» entra en Mis lecturas de un toque`);

  // 2. Pendiente y lo quiero.
  const pendiente = await desdeBusqueda('El infinito en un junco', 'Lo tengo pendiente');
  comprobar(await hayEn('pendientes', pendiente), `«${pendiente}» entra en Pendientes`);

  const quiero = await desdeBusqueda('La sombra del viento', 'Me lo apunto');
  comprobar(await hayEn('quiero', quiero), `«${quiero}» entra en Los quiero`);

  // 3. Leyendo, y terminar desde Inicio.
  const leyendo = await desdeBusqueda('Los pilares de la Tierra', 'Lo estoy leyendo');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await shot('s60-leyendo');
  comprobar(
    (await page.locator('body').innerText()).includes(leyendo.slice(0, 20)),
    `«${leyendo}» sale en "Estás leyendo"`
  );
  // "Lo he terminado" vive DENTRO del modal desde el 28-12-2026 (§12), así
  // que primero hay que abrirlo pulsando la fila.
  await page.locator('section:has-text("Estás leyendo") button').first().click();
  await page.waitForSelector('dialog[open]');
  await page.click('dialog button:has-text("Lo he terminado")');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);
  comprobar(
    await hayEn('lecturas', leyendo),
    `«${leyendo}» se termina de un toque desde Inicio`
  );
  // Y con la fecha de HOY puesta: venía de "Leyendo", así que la fecha sí se
  // sabe (§5.7). Se comprueba EN LA BASE y no en la ficha, porque lo que hay
  // que afirmar es qué se ha guardado, no cómo se pinta.
  const hoy = new Date().toISOString().slice(0, 10);
  const { data: sesiones } = await db
    .from('reading_sessions')
    .select('finished_on, outcome')
    .eq('user_id', userId)
    .eq('outcome', 'finished');
  comprobar(
    (sesiones ?? []).some((r) => r.finished_on === hoy),
    `la lectura cerrada desde "Leyendo" lleva la fecha de hoy (${JSON.stringify(sesiones)})`
  );
  comprobar(
    (sesiones ?? []).some((r) => r.finished_on === null),
    'y la que entró ya leída se guarda SIN fecha, que es lo correcto'
  );

  // 4. El camino al formulario sigue estando, pero YA NO ES UN ENLACE DEL
  //    MODAL: "Añadir valoración y reseña" se retiro el 02-01-2027 —el modal
  //    es para decidir y resenar es trabajo de la ficha—, y el pie lleva a
  //    /libros/<id>, donde vive el formulario. Esta prueba exigia el enlace
  //    viejo, asi que se reescribe y pasa a exigir el nuevo.
  await page.goto(`${BASE}/buscar?q=Rayuela`, { waitUntil: 'networkidle' });
  await page.locator('li:has(button) button').first().click();
  await page.waitForSelector('dialog[open]');
  comprobar(
    (await page.locator('dialog a:has-text("Ver ficha completa")').count()) > 0,
    'el modal sigue llevando a la ficha, que es donde se resena'
  );
  comprobar(
    (await page.locator('dialog a:has-text("Añadir valoración y reseña")').count()) === 0,
    'y ya no ofrece el formulario dentro del modal'
  );

  comprobar(errores.length === 0, `sin errores de página (${errores.join(' | ')})`);

  await browser.close();
  console.log(fallos.length === 0 ? '\nsmoke60 OK' : `\nsmoke60 FALLA: ${fallos.join(' · ')}`);
  process.exit(fallos.length === 0 ? 0 : 1);
})();
