// Captura las cinco pantallas con listados de libros, a 390 px, para mirar el
// diseno unificado del 18-12-2026.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `vla_${rand}`, B = `vlb_${rand}`;
const password = 'ClaveSegura123';
const T1 = `Patria de prueba ${rand}`;
const T2 = `El infinito en un junco ${rand}`;
const T3 = `Los asquerosos ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const shot = (n) => page.screenshot({ path: `${DIR}/vl-${n}.png`, fullPage: true });

  async function registrar(u) {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${u}`);
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login');
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(BASE + '/'), page.click('button[type="submit"]')]);
  }
  async function alta(titulo, estado, nota) {
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.fill('#autor', 'Fernando Aramburu');
    await page.fill('#first_year', '2016');
    await page.check(`input[name="estado"][value="${estado}"]`);
    await page.click('button[type="submit"]');
    if (estado === 'leido') {
      await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/);
      if (nota) await page.click(`label:has-text("${nota} de 5 estrellas")`);
      await page.fill('textarea[name="review"]', 'Una resena corta para ver como queda la fila.');
      await page.click('button[type="submit"]');
      await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
    }
  }

  try {
    // B comparte actividad y tiene tres libros.
    await registrar(B);
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.locator('label:has(input[name="default_visibility"][value="contacts"])').first().click();
    await page.check('input[name="share_activity"]');
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.');
    await alta(T1, 'leido', '4,5');
    await alta(T2, 'leido', '5,0');
    await alta(T3, 'pendiente');
    await logout();

    // A: contacto de B, con un libro propio leyendo y otro leido.
    await registrar(A);
    await alta(`Rayuela ${rand}`, 'leido', '4,0');
    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', `Leyendo ahora ${rand}`);
    await page.fill('#autor', 'Irene Vallejo');
    await page.check('input[name="estado"][value="pendiente"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/);
    // El estado "Leyendo" solo se pone desde la ficha.
    await page.click('button:has-text("Leyendo")');
    await page.waitForTimeout(1500);

    await pedirContacto(page, BASE, B);
    await logout();
    await login(B);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await page.click(`a:has-text("${A}")`);
    await Promise.all([page.waitForSelector('text="Contacto"'), page.click('button:has-text("Aceptar")')]);
    await logout();

    await login(A);
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await shot('1-inicio');
    await page.goto(`${BASE}/biblioteca`, { waitUntil: 'networkidle' });
    await shot('2-biblioteca');
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=${T1}`);
    await shot('3-actividad');
    await page.goto(`${BASE}/contactos?tab=lecturas`, { waitUntil: 'networkidle' });
    await shot('4-sus-lecturas');
    await page.goto(`${BASE}/perfil/${B}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(`text=${T1}`);
    await shot('5-estanteria-contacto');
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria')}`, { waitUntil: 'networkidle' });
    await shot('6-buscar');
    await page.goto(`${BASE}/perfil`, { waitUntil: 'networkidle' });
    await shot('7-mi-perfil');

    console.log('OK', A, B);
    if (errors.length) console.log('CONSOLA:', errors.slice(0, 5).join(' | '));
  } catch (e) {
    console.log('FALLO:', e.message);
    await shot('error');
    console.log('url', page.url());
  } finally {
    await browser.close();
  }
})();
