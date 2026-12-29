// ¿Se vuelve a pedir el perfil al navegar? Se cuenta la marca que deja
// perfilDeLaSesion en el log del servidor: primero en una carga de verdad, y
// luego al navegar por la barra inferior, que son navegaciones de cliente.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const fs = require('fs');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const LOG = 'c:/Repositorios/Libralia/.next/dev/logs/next-development.log';
const rand = Math.random().toString(36).slice(2, 7);
const u = `med_${rand}`;

const cuenta = () =>
  (fs.readFileSync(LOG, 'utf8').match(/\[MEDIR-CARA\]/g) || []).length;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  try {
    await registrar(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
    await page.waitForSelector(`text=Hola, ${u}`, { timeout: 20000 });

    // Una carga de verdad, con recarga del navegador.
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('a[aria-label="Ir a mi perfil"]', { timeout: 20000 });
    // El indicador de desarrollo de Next se pone encima de la barra inferior
    // y se come los clics. Solo existe en dev.
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
    await page.waitForTimeout(2500);
    const antes = cuenta();

    // Y ahora cuatro navegaciones de cliente, pulsando la barra inferior.
    for (const [href, espera] of [
      ['/biblioteca', 'Mi biblioteca'],
      ['/buscar', 'Buscar'],
      ['/actividad', 'Actividad'],
      ['/contactos', 'Contactos'],
    ]) {
      await page.click(`nav[aria-label="Navegación principal"] a[href="${href}"]`);
      await page.waitForURL(`${BASE}${href}`, { timeout: 20000 });
      await page.waitForSelector(`h1:has-text("${espera}")`, { timeout: 20000 });
      await page.waitForSelector('a[aria-label="Ir a mi perfil"]', { timeout: 20000 });
    }
    await page.waitForTimeout(3000);
    const despues = cuenta();

    console.log(`carga de verdad: ${antes} peticiones del perfil acumuladas`);
    console.log(`tras 4 navegaciones de cliente: ${despues} (${despues - antes} nuevas)`);
    console.log(
      despues - antes === 0
        ? 'RESULTADO: no se vuelve a pedir al navegar.'
        : `RESULTADO: se vuelve a pedir ${despues - antes} veces, una por navegacion.`
    );
  } catch (err) {
    console.log('FALLO:', err.message);
    await page.screenshot({ path: 'ERROR-medir.png', fullPage: true });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
