// La búsqueda consulta las dos fuentes siempre, sin pedirlo; ofrece ver más
// resultados; y el campo no se queda con lo que buscaste la vez anterior.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const user = `bus_${rand}`;
const shots = [];
const errores = [];

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
  p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
  const shot = async (n) => {
    const r = `${DIR}/${n}.png`;
    await p.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };
  // Desde el 19-12-2026 los resultados van en una sola lista, sin titular
  // por fuente: lo que se cuenta son las filas.
  const contarResultados = () => p.locator('ul > li').count();

  try {
    await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
    console.log('1. cuenta creada');

    // 2. Un término muy común: en la base hay de sobra, y aun así tiene que
    //    consultar Google sin que nadie pulse nada.
    await p.goto(`${BASE}/buscar?q=${encodeURIComponent('el')}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(3000);
    const texto = await p.locator('main').first().innerText();
    const externos = await contarResultados();
    console.log(`2. la búsqueda devuelve ${externos} resultados en una sola lista`);
    if (externos === 0) throw new Error('No ha devuelto ningún resultado');
    // Los titulares retirados el 19-12-2026. El de casa decia "En Libralia";
    // tras el cambio de nombre (20-12-2026) diria "En Libbook", asi que se
    // busca ese. Va anclado a principio de linea para no confundirlo con
    // "Buscamos en Libbook...", que es el texto de ayuda y si debe salir.
    if (/^En Libbook$|catálogo de Google Books/m.test(texto)) {
      throw new Error('Sigue separando los resultados por su fuente');
    }
    if (/Buscar también en Google Books/.test(texto)) {
      throw new Error('Sigue pidiendo pulsar para buscar en Google');
    }
    await shot('s32-01-ambas-fuentes');

    // 3. Ofrece ver más resultados, y al pedirlos hay más que antes.
    const verMas = p.locator('a:has-text("Ver más resultados")');
    console.log(`3. ofrece "Ver más resultados": ${(await verMas.count()) > 0}`);
    if ((await verMas.count()) === 0) throw new Error('No ofrece ver más resultados');
    await verMas.first().click();
    await p.waitForURL(/mas=1/, { timeout: 20000 });
    await p.waitForSelector('ul > li', { timeout: 30000 });
    await p.waitForFunction((n) => document.querySelectorAll('ul > li').length > n, externos, {
      timeout: 30000,
    });
    const ampliados = await contarResultados();
    console.log(`4. al ampliar: ${externos} -> ${ampliados} resultados`);
    if (ampliados <= externos) throw new Error('Ver más no ha traído más resultados');
    await shot('s32-02-ampliado');

    // 5. El campo enseña lo que se ha buscado, no lo anterior. Se navega de
    //    una búsqueda a otra sin recargar, que es cuando fallaba.
    await p.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria')}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    const campo = p.locator('input[name="q"]').locator('visible=true').first();
    await campo.fill('Rayuela');
    await p.locator('button:has-text("Buscar")').locator('visible=true').first().click();
    await p.waitForURL(/q=Rayuela/, { timeout: 20000 });
    await p.waitForTimeout(2500);
    const valor = await p
      .locator('input[name="q"]')
      .locator('visible=true')
      .first()
      .inputValue();
    console.log(`5. tras buscar "Rayuela" el campo dice: "${valor}"`);
    if (valor !== 'Rayuela') throw new Error(`El campo se ha quedado en "${valor}"`);
    await shot('s32-03-campo-sincronizado');

    // 6. Y al volver atrás, el campo acompaña al término de esa búsqueda.
    await p.goBack({ waitUntil: 'networkidle' });
    await p.waitForTimeout(2500);
    const atras = await p
      .locator('input[name="q"]')
      .locator('visible=true')
      .first()
      .inputValue();
    console.log(`6. al volver atrás el campo dice: "${atras}"`);
    if (atras !== 'Patria') throw new Error(`Al volver atrás el campo dice "${atras}"`);

    console.log('\nOK: busca en las dos fuentes sola, amplía resultados y el campo va al día.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR32-estado-final');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
