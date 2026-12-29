require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const apagarCompartir = require('./apagar-compartir');

const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro para exportar ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  try {
    // 0. Crear cuenta y un libro de referencia
    await registrar(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="lo_quiero"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });

    // 1. Ir a Mi cuenta y descargar los datos
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Exportar mis datos', { timeout: 10000 });
    await shot('21-mi-cuenta');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('text=Descargar mis datos'),
    ]);
    const exportPath = await download.path();
    const fs = require('fs');
    const exportado = JSON.parse(fs.readFileSync(exportPath, 'utf8'));

    if (exportado.perfil?.username !== username) {
      throw new Error('El export no contiene el perfil correcto');
    }
    const libroExportado = (exportado.libros || []).find(
      (l) => l.works?.original_title === titulo
    );
    if (!libroExportado) {
      throw new Error('El export no contiene el libro recién creado');
    }
    console.log('Export OK, claves:', Object.keys(exportado));

    // 2. Intentar borrar la cuenta con una confirmación incorrecta
    await page.fill('#confirmacion', 'nombre-incorrecto');
    await page.click('button:has-text("Borrar mi cuenta definitivamente")');
    await page.waitForSelector('text=Escribe tu nombre de usuario exactamente', {
      timeout: 10000,
    });
    await shot('22-borrado-confirmacion-incorrecta');

    // 3. Borrar la cuenta de verdad
    await page.fill('#confirmacion', username);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 15000 }),
      page.click('button:has-text("Borrar mi cuenta definitivamente")'),
    ]);
    await page.waitForSelector('text=Iniciar sesión', { timeout: 10000 });
    await shot('23-tras-borrar-cuenta');

    // 4. Comprobar que ya no se puede iniciar sesión con esas credenciales
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await page.click('button[type="submit"]');
    await page.waitForSelector('[role="alert"]', { timeout: 10000 });
    const bodyLoginFallido = await page.innerText('body');
    if (bodyLoginFallido.includes(`Hola, ${username}`)) {
      throw new Error('Se pudo iniciar sesión con una cuenta ya borrada');
    }
    await shot('24-login-tras-borrado-falla');

    console.log('OK: exportar datos + borrar cuenta funcionó.');
    console.log('username probado:', username, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR6-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
