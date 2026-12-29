// Capturas de la marca con el logo nuevo: bienvenida (grande), login
// (pequeño) e Inicio con sesión (cabecera).

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const user = `log_${rand}`;

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();
  try {
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${DIR}/logo-01-bienvenida.png` });

    await p.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${DIR}/logo-02-login.png` });

    await registrar(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${DIR}/logo-03-inicio.png` });

    console.log('capturas listas');
  } finally {
    await browser.close();
  }
})();
