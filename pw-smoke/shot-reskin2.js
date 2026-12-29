require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `reskin2_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const shots = [];

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    await registrar(page, BASE, { username: username, email: email, password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    await page.goto(`${BASE}/listas`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Mis listas');
    await shot('r2-listas');

    await page.goto(`${BASE}/estadisticas`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Estadísticas');
    await shot('r2-estadisticas');

    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Contactos');
    await shot('r2-contactos');

    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Mi perfil');
    await shot('r2-perfil');

    await page.goto(`${BASE}/perfil/${username}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Este es tu perfil público');
    await shot('r2-perfil-publico');

    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Mi cuenta');
    await shot('r2-cuenta');

    console.log('OK: capturas de Listas/Estadísticas/Contactos/Perfil/Cuenta tomadas.');
    console.log('screenshots:', shots.join(', '));
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERRORr2-estado-final');
    console.log('screenshots:', shots.join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
