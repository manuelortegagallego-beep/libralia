// Mide el tiempo de respuesta del servidor (TTFB) de cada pantalla con
// sesión, sobre el build de producción. Repite cada una varias veces y se
// queda con la mediana, para que un pico no mande.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.MEDIR_BASE || 'http://localhost:3100';
const VUELTAS = Number(process.env.MEDIR_VUELTAS || 5);
const rand = Math.random().toString(36).slice(2, 7);
const user = `med_${rand}`;

const mediana = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const p = await c.newPage();

  const registrar = async () => {
    await altaDeCuenta(p, BASE, { username: user, email: `${user}@gmail.com`, password: 'ClaveSegura123' });
  };

  // TTFB del documento: lo que tarda el servidor en empezar a contestar.
  const medir = async (ruta) => {
    const tiempos = [];
    for (let i = 0; i < VUELTAS; i++) {
      await p.goto(`${BASE}${ruta}`, { waitUntil: 'domcontentloaded' });
      const t = await p.evaluate(() => {
        const n = performance.getEntriesByType('navigation')[0];
        return { ttfb: n.responseStart - n.requestStart, completo: n.duration };
      });
      tiempos.push(t);
    }
    return {
      ttfb: Math.round(mediana(tiempos.map((t) => t.ttfb))),
      completo: Math.round(mediana(tiempos.map((t) => t.completo))),
    };
  };

  try {
    await registrar();
    // Un libro en la biblioteca, para que las pantallas no midan en vacío.
    await p.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}&externo=1&estado=pendiente`, {
      waitUntil: 'networkidle',
    });
    await p.waitForSelector('form button:has-text("Añadir")', { timeout: 25000 });
    await p.locator('form button:has-text("Añadir")').first().click();
    await p.waitForURL(/\/libros\/[0-9a-f-]+/, { timeout: 25000 });
    const urlLibro = p.url().match(/\/libros\/[0-9a-f-]+/)[0];

    const rutas = [
      ['Inicio', '/'],
      ['Biblioteca', '/biblioteca'],
      ['Buscar (vacío)', '/buscar'],
      ['Actividad', '/actividad'],
      ['Perfil', '/perfil'],
      ['Perfil (editar)', '/perfil?editar=1'],
      ['Estadísticas', '/estadisticas'],
      ['Contactos', '/contactos'],
      ['Ficha de libro', urlLibro],
    ];

    console.log(`medidas sobre ${BASE} · mediana de ${VUELTAS} cargas\n`);
    console.log('pantalla'.padEnd(18), 'TTFB'.padStart(8), 'carga'.padStart(8));
    for (const [nombre, ruta] of rutas) {
      const m = await medir(ruta);
      console.log(nombre.padEnd(18), `${m.ttfb} ms`.padStart(8), `${m.completo} ms`.padStart(8));
    }
  } catch (e) {
    console.log('FALLO:', e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
