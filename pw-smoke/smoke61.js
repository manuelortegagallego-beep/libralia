// smoke61: aceptar, rechazar y cancelar una solicitud desde su pestaña
// (31-12-2026, CLAUDE.md §4.23).
//
// POR QUÉ: hasta hoy esa pestaña no ofrecía NADA. Para aceptar había que
// entrar en el perfil del otro, y para rechazar o cancelar no había forma
// desde allí. La acción ya existía (`eliminarContacto` borra la fila en los
// dos sentidos); lo que faltaba era ofrecerla.
//
// Lo que vigila:
//   1. "Cancelar" retira una solicitud que mandaste tú, y la lista queda
//      vacía SIN recargar — si no, lo natural es volver a pulsar.
//   2. "Rechazar" retira una que te llegó.
//   3. "Aceptar" crea el contacto de verdad, no solo cambia la pantalla.
require('./marcar-al-salir');
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const pedirContacto = require('./pedir-contacto');

const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `sol_a${rand}`, B = `sol_b${rand}`, C = `sol_c${rand}`;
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
  const solicitudes = () =>
    page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
  const texto = () => page.locator('body').innerText();

  // A manda a B y a C.
  await entrar(B);
  await salir();
  await entrar(C);
  await salir();
  await entrar(A);
  await pedirContacto(page, BASE, B);
  await pedirContacto(page, BASE, C);

  // 1. A cancela la de C desde su pestaña.
  await solicitudes();
  await shot('s61-enviadas');
  comprobar((await texto()).includes(C), `la solicitud a @${C} aparece en Enviadas`);
  const filaC = page.locator(`li:has-text("${C}")`);
  await filaC.locator('button:has-text("Cancelar")').click();
  // Que la fila desaparezca ES la aserción, y además es la única señal
  // determinista: `waitForURL(/tab=solicitudes/)` resolvería al instante,
  // porque ya estamos en esa URL (el mismo tropiezo que en smoke60).
  const seFue = await filaC
    .waitFor({ state: 'detached', timeout: 15000 })
    .then(() => true, () => false);
  comprobar(seFue, `tras cancelar, @${C} ya no sale — y SIN recargar`);
  comprobar((await texto()).includes(B), `la de @${B} sigue en pie`);

  // 2. B rechaza la suya.
  await salir();
  await login(B);
  await solicitudes();
  comprobar((await texto()).includes(A), `a @${B} le ha llegado la de @${A}`);
  const filaA = page.locator(`li:has-text("${A}")`);
  await filaA.locator('button:has-text("Rechazar")').click();
  const rechazada = await filaA
    .waitFor({ state: 'detached', timeout: 15000 })
    .then(() => true, () => false);
  await shot('s61-rechazada');
  comprobar(rechazada, 'tras rechazar, la solicitud desaparece');

  // 3. Y aceptar crea el contacto de verdad.
  await salir();
  await login(A);
  await pedirContacto(page, BASE, B);
  await salir();
  await login(B);
  await solicitudes();
  const pendiente = page.locator(`li:has-text("${A}")`);
  await pendiente.locator('button:has-text("Aceptar")').click();
  await pendiente.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
  await shot('s61-aceptada');
  comprobar((await texto()).includes(A), `@${A} es ya contacto de @${B}`);

  comprobar(errores.length === 0, `sin errores de página (${errores.join(' | ')})`);
  await browser.close();
  console.log(fallos.length === 0 ? '\nsmoke61 OK' : `\nsmoke61 FALLA: ${fallos.join(' · ')}`);
  process.exit(fallos.length === 0 ? 0 : 1);
})();
