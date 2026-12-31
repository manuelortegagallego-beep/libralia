// smoke62: reportar un comentario (31-12-2026, CLAUDE.md §4.23).
//
// Hasta hoy solo se podía reportar a una PERSONA, desde su perfil, y eso
// dejaba fuera el caso corriente: un comentario concreto en el evento de
// alguien. ESTO NO AÑADE MODERACIÓN (§4.16 la dejó fuera a propósito): es
// una vía para avisar, y se revisa en Studio como el resto.
//
// Lo que vigila:
//   1. "Reportar" sale en los comentarios AJENOS y no en los propios.
//   2. El reporte llega a `reports` apuntando al comentario y a su autor.
//   3. Y SE GUARDA EL TEXTO DENUNCIADO, que es la excepción consciente a
//      §4.9: sin él, un reporte de algo ya borrado no se puede revisar.
require('./marcar-al-salir');
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const pedirContacto = require('./pedir-contacto');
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
const DUENO = `rep_d${rand}`, AUTOR = `rep_a${rand}`;
const password = 'ClaveSegura123';
const COMENTARIO = `Comentario que molesta ${rand}`;
const MOTIVO = `Falta al respeto ${rand}`;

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

  const entrar = (u) =>
    registrar(page, BASE, { username: u, email: `${u}@gmail.com`, password });
  async function salir() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'domcontentloaded' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(`${BASE}/login`);
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(`${BASE}/`), page.click('button[type="submit"]')]);
  }

  // El dueño añade un libro: eso publica un alta en el feed de sus contactos.
  const duenoId = await entrar(DUENO);
  await page.goto(`${BASE}/buscar?q=Rayuela`, { waitUntil: 'networkidle' });
  await page.locator('li:has(button) button').first().click();
  await page.waitForSelector('dialog[open]');
  await page.click('dialog button:has-text("Me lo apunto")');
  await page.waitForURL(/#r-/, { timeout: 45000 });
  const workId = page.url().split('#r-')[1];
  comprobar(Boolean(workId), 'el libro se ha dado de alta');
  await salir();

  // El otro se hace contacto suyo.
  const autorId = await entrar(AUTOR);
  await pedirContacto(page, BASE, DUENO);
  await salir();
  await login(DUENO);
  await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
  const fila = page.locator(`li:has-text("${AUTOR}")`);
  await fila.locator('button:has-text("Aceptar")').click();
  await fila.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await salir();

  // Y comenta el alta desde Actividad.
  await login(AUTOR);
  await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
  await page.click('button:has-text("Comentar"), summary:has-text("Comentar")');
  await page.fill('textarea', COMENTARIO);
  await page.click('button:has-text("Publicar")');
  await page.waitForSelector(`text=${COMENTARIO}`);
  // En el suyo propio no se ofrece reportar.
  comprobar(
    (await page.locator('button:has-text("Reportar")').count()) === 0,
    'en un comentario propio NO se ofrece reportar'
  );
  await salir();

  // El dueño lo lee en la ficha de su libro y lo reporta.
  await login(DUENO);
  await page.goto(`${BASE}/libros/${workId}`, { waitUntil: 'networkidle' });
  await page.waitForSelector(`text=${COMENTARIO}`);
  await shot('s62-ficha');
  comprobar(
    (await page.locator('button:has-text("Reportar")').count()) > 0,
    'en un comentario ajeno SÍ se ofrece reportar'
  );
  await page.click('button:has-text("Reportar")');
  await page.fill('textarea[id^="motivo-"]', MOTIVO);
  await page.click('button:has-text("Enviar reporte")');
  await page.waitForSelector('text=Gracias, lo revisaremos.');
  await shot('s62-reportado');

  const { data: reportes } = await db
    .from('reports')
    .select('reporter_id, target_user_id, comment_alta_id, comment_lectura_id, comment_text, reason')
    .eq('reporter_id', duenoId);
  const r = (reportes ?? [])[0];
  comprobar(Boolean(r), 'el reporte ha llegado a la base');
  comprobar(r?.target_user_id === autorId, 'apunta al AUTOR del comentario');
  comprobar(Boolean(r?.comment_alta_id), 'apunta al comentario del alta');
  comprobar(r?.comment_lectura_id === null, 'y no a uno de lectura, que son dos columnas');
  comprobar(r?.comment_text === COMENTARIO, 'se ha guardado el texto denunciado');
  comprobar(r?.reason === MOTIVO, 'y el motivo que escribió quien reporta');

  comprobar(errores.length === 0, `sin errores de página (${errores.join(' | ')})`);
  await browser.close();
  console.log(fallos.length === 0 ? '\nsmoke62 OK' : `\nsmoke62 FALLA: ${fallos.join(' · ')}`);
  process.exit(fallos.length === 0 ? 0 : 1);
})();
