// smoke59: el directorio de personas (31-12-2026, CLAUDE.md §4.23).
//
// Lo que vigila:
//   1. Se busca por una PARTE del nombre, no solo por el @usuario exacto.
//      Es lo que deroga la decisión de §12 y es lo primero que hay que
//      poder afirmar.
//   2. Con menos de 3 letras no se devuelve nada: es el primero de los tres
//      frenos, y sin él se saca media base escribiendo una vocal.
//   3. Quien se quita del directorio DESAPARECE de ahí... y sigue
//      encontrándose por su @usuario exacto desde Contactos. Las dos
//      mitades, porque es justo esa diferencia la que hace que el
//      interruptor signifique "no salgo al buscar" y no "soy inencontrable".
//   4. "Conectar" desde la lista vuelve A LA LISTA, no al perfil del otro, y
//      la fila pasa a decir "Solicitud enviada".
//
// Lo que NO prueba: el bloqueo, que ya lo vigilan los casos 169-170 de la
// suite pgTAP, que es donde vive la autorización (§4.1).
require('./marcar-al-salir');
const { chromium } = require('playwright');
const { registrar } = require('./registrar');

const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
// El nombre mostrado lleva una parte común para poder buscar "por la mitad".
const BUSCA = `dir_b${rand}`;
const SALE = `dir_s${rand}`;
const ESCONDE = `dir_e${rand}`;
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

  async function entrar(u) {
    await registrar(page, BASE, { username: u, email: `${u}@gmail.com`, password });
  }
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
  const buscarPersonas = async (texto) => {
    await page.goto(`${BASE}/buscar?tipo=personas&q=${encodeURIComponent(texto)}`, {
      waitUntil: 'networkidle',
    });
  };

  // --- Dos vecinos y un escondido ------------------------------------------
  await entrar(SALE);
  await salir();
  await entrar(ESCONDE);

  // Se quita del directorio desde Perfil -> Editar, que es donde vive el
  // interruptor, junto a los otros dos ajustes de privacidad.
  await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
  await page.uncheck('input[name="discoverable"]');
  await page.click('button[type="submit"]:has-text("Guardar")');
  await page.waitForSelector('text=Perfil guardado.');
  await salir();

  await entrar(BUSCA);

  // 1. Por una parte del nombre, no por el @usuario entero.
  const trozo = `dir_s${rand}`.slice(0, 6); // "dir_s" + la primera del azar
  await buscarPersonas(trozo);
  await shot('s59-parcial');
  comprobar(
    await page.locator(`text=@${SALE}`).count() > 0,
    `se encuentra a @${SALE} buscando "${trozo}"`
  );

  // 2. Con menos de 3 letras, nada.
  await buscarPersonas('di');
  comprobar(
    await page.locator('text=Escribe al menos 3 letras.').count() > 0,
    'con dos letras no se busca'
  );

  // 3. Quien se quitó no sale...
  await buscarPersonas(`dir_e${rand}`);
  await shot('s59-escondido');
  comprobar(
    await page.locator(`text=@${ESCONDE}`).count() === 0,
    `@${ESCONDE} no sale en el directorio`
  );
  // ...y sin embargo se encuentra por su @usuario exacto desde Contactos.
  await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
  await page.fill('#q', ESCONDE);
  await page.click(`button:has-text("Buscar @${ESCONDE} en Libbook")`);
  // "Enviar solicitud" hasta el 01-01-2027; ahora el boton es "Seguir"
  // (CLAUDE.md §4.24). Se reescribe, no se silencia.
  await page.waitForSelector('button:has-text("Seguir")');
  comprobar(true, `@${ESCONDE} se sigue encontrando por su @usuario exacto`);

  // 4. Seguir desde la lista vuelve a la lista.
  await buscarPersonas(trozo);
  await Promise.all([
    page.waitForURL(/tipo=personas/),
    page.click('button:has-text("Seguir")'),
  ]);
  await shot('s59-seguido');
  comprobar(page.url().includes('tipo=personas'), 'tras seguir se vuelve a la lista');
  // Sin recargar: es lo que de verdad hay que exigir, porque sin señal de
  // que haya pasado algo lo natural es volver a pulsar — y la segunda vez la
  // rechazan la política y la clave primaria de `follows`.
  //
  // Dice "Siguiendo" y no "Solicitado" porque estos perfiles nacen publicos
  // y el trigger acepta al insertar (§4.24). Hasta hoy decía "Solicitud
  // enviada", que era el vinculo `enviada` del modelo de contactos.
  const alVuelo = await page
    .locator('button:has-text("Siguiendo")')
    .first()
    .waitFor({ timeout: 5000 })
    .then(() => true, () => false);
  await page.reload({ waitUntil: 'networkidle' });
  const trasRecargar = (await page.locator('button:has-text("Siguiendo")').count()) > 0;
  comprobar(trasRecargar, 'el seguimiento se ha guardado de verdad');
  comprobar(alVuelo, 'la fila dice "Siguiendo" SIN recargar');

  comprobar(errores.length === 0, `sin errores de página (${errores.join(' | ')})`);

  await browser.close();
  console.log(fallos.length === 0 ? '\nsmoke59 OK' : `\nsmoke59 FALLA: ${fallos.join(' · ')}`);
  process.exit(fallos.length === 0 ? 0 : 1);
})();
