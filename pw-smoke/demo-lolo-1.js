// Montaje de la demostración para loloortega, parte 1.
//
// Crea dos cuentas con nombre y bio de verdad, las hace contacto entre sí,
// una de ellas pide contacto a loloortega y publica un libro en su actividad.
//
// A partir de ahí hacen falta dos acciones suyas (aceptar y comentar), y
// entonces la parte 2 genera los dos avisos: uno de un contacto suyo y otro
// de alguien a quien no conoce de nada.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'https://libralia-1cdffmjqk-libralia1.vercel.app';
const DESTINO = 'loloortega';

// Conocida: le pedirá contacto a loloortega y acabará siendo contacto suyo.
const CONOCIDA = {
  usuario: 'marta_demo',
  nombre: 'Marta Ferrer',
  bio: 'Novela negra y ensayo. Siempre con dos libros a medias.',
};
// Desconocida: será contacto de Marta, pero NUNCA de loloortega.
const DESCONOCIDA = {
  usuario: 'jorge_demo',
  nombre: 'Jorge Peña',
  bio: 'Leo historia y de vez en cuando ciencia ficción. Del club de lectura del barrio.',
};
const CLAVE = 'DemoLibralia2026';

const errores = [];

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const p = await c.newPage();
    p.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
    return p;
  };
  const registrar = async (page, quien) => {
    await altaDeCuenta(page, BASE, { username: quien.usuario, email: `${quien.usuario}@gmail.com`, password: CLAVE });
  };
  // Nombre visible y bio, para que la tarjeta de presentación tenga algo que
  // enseñar: es justo lo que se quiere ver en el perfil de un desconocido.
  const ponerPerfil = async (page, quien) => {
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('textarea', { timeout: 30000 });
    const nombre = page.locator('input#display_name, input[name="display_name"]')
      .locator('visible=true')
      .first();
    if (await nombre.count()) await nombre.fill(quien.nombre);
    await page.locator('textarea').locator('visible=true').first().fill(quien.bio);
    await page.locator('button:has-text("Guardar")').locator('visible=true').first().click();
    await page.waitForTimeout(3000);
  };

  let pm, pj;
  try {
    pm = await ctx();
    pj = await ctx();

    await registrar(pm, CONOCIDA);
    await ponerPerfil(pm, CONOCIDA);
    console.log(`1. creada ${CONOCIDA.usuario} (${CONOCIDA.nombre})`);

    await registrar(pj, DESCONOCIDA);
    await ponerPerfil(pj, DESCONOCIDA);
    console.log(`2. creada ${DESCONOCIDA.usuario} (${DESCONOCIDA.nombre})`);

    // Jorge y Marta se hacen contactos entre ellos.
    await pj.goto(`${BASE}/i/${CONOCIDA.usuario}`, { waitUntil: 'networkidle' });
    await pj.waitForTimeout(2500);
    await pm.goto(`${BASE}/perfil/${DESCONOCIDA.usuario}`, { waitUntil: 'networkidle' });
    await pm.waitForSelector('button:has-text("Aceptar")', { timeout: 30000 });
    await pm.locator('button:has-text("Aceptar")').locator('visible=true').first().click();
    await pm.waitForTimeout(3000);
    console.log('3. Marta y Jorge son contactos entre sí');

    // Marta publica un libro en su actividad: ahí es donde loloortega
    // comentará, y es lo que convierte a Jorge en "un desconocido que
    // contesta en un hilo donde tú ya habías hablado".
    await pm.goto(`${BASE}/buscar?q=${encodeURIComponent('Patria Aramburu')}&estado=pendiente`, {
      waitUntil: 'networkidle',
    });
    await pm.waitForSelector('form button:has-text("Añadir")', { timeout: 30000 });
    await pm.locator('form button:has-text("Añadir")').first().click();
    await pm.waitForURL(/\/libros\/|\/compartir/, { timeout: 30000 });
    if (pm.url().includes('/compartir')) {
      await pm.locator('button:has-text("Sí")').locator('visible=true').first().click();
      await pm.waitForTimeout(3000);
    }
    console.log('4. Marta publica «Patria» en su actividad');

    // Y Marta le pide contacto a loloortega.
    await pm.goto(`${BASE}/i/${DESTINO}`, { waitUntil: 'networkidle' });
    await pm.waitForTimeout(3000);
    const llego = pm.url().includes(DESTINO);
    console.log(`5. Marta le ha pedido contacto a ${DESTINO}: ${llego}`);
    if (!llego) throw new Error(`La solicitud no salió: acabó en ${pm.url()}`);

    if (errores.length) throw new Error(`Errores: ${errores.join(' | ')}`);

    console.log('\nLISTO. Ahora hacen falta dos cosas tuyas:');
    console.log(`  a) Acepta la solicitud de ${CONOCIDA.nombre} (@${CONOCIDA.usuario}).`);
    console.log('  b) En Actividad verás su «Patria». Escribe un comentario ahí.');
    console.log('\nCuentas creadas (misma clave para las dos):');
    console.log(`  @${CONOCIDA.usuario} / ${CONOCIDA.usuario}@gmail.com`);
    console.log(`  @${DESCONOCIDA.usuario} / ${DESCONOCIDA.usuario}@gmail.com`);
    console.log(`  clave: ${CLAVE}`);
  } catch (e) {
    console.log(`\nFALLO: ${e.message}`);
    if (errores.length) console.log(`consola: ${errores.join(' | ')}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
