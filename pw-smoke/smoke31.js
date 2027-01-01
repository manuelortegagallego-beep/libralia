// La biblioteca de un contacto, repartida en pestañas: Sus lecturas,
// Pendientes y Los quiere. Y que cada libro caiga en la suya.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { seguirA } = require('./seguir-a');
const { perfilPrivado } = require('./seguir-a');
const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `tab_a_${rand}`;
const bob = `tab_b_${rand}`;
const shots = [];
const errores = [];

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 180)));
    p.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
    return p;
  };
  const shot = async (page, n) => {
    const r = `${DIR}/${n}.png`;
    await page.screenshot({ path: r, fullPage: true });
    shots.push(r);
  };
  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };
  // Añade un libro a la biblioteca en el estado pedido, desde la búsqueda.
  const anadir = (page, titulo, estado) =>
    anadirDesdeBuscar(page, BASE, titulo, `${estado}`);

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    // 2. Bob llena su biblioteca con un libro de cada tipo.
    await anadir(pb, 'Patria Aramburu', 'pendiente');
    await anadir(pb, 'La sombra del viento', 'lo_quiero');
    await anadir(pb, 'Rayuela Cortazar', 'leido');
    // "Leído" acaba en su formulario: se guarda sin tocar nada más.
    if (pb.url().includes('/leido')) {
      await pb.locator('button:has-text("Guardar lectura")').locator('visible=true').first().click();
      await pb.waitForURL((u) => !u.pathname.endsWith('/leido'), { timeout: 25000 });
      if (pb.url().includes('/compartir')) {
        await pb.locator('button:has-text("No")').locator('visible=true').first().click();
        await pb.waitForTimeout(2000);
      }
    }
    console.log('2. Bob tiene un pendiente, un "lo quiero" y un leído');

    // 3. Son contactos, así que Ana ve su biblioteca.
    // Desde la apertura (§4.24) un perfil nace PUBLICO, asi que seguir se
    // acepta al insertar y NO hay nada que aceptar: el boton que esperaba
    // esta prueba no existe. Se siguen los DOS para conservar el vinculo
    // mutuo que daba por hecho.
    await seguirA(pa, BASE, bob);
    await seguirA(pb, BASE, ana);
    console.log('3. son contactos');

    // 4. Las tres pestañas están, con los nombres pedidos.
    await pa.goto(`${BASE}/perfil/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const texto = await pa.locator('main').first().innerText();
    const tabs = ['Sus lecturas', 'Pendientes', 'Los quiere'];
    const estan = tabs.filter((t) => texto.includes(t));
    console.log(`4. pestañas: ${JSON.stringify(estan)}`);
    if (estan.length !== 3) throw new Error(`Faltan pestañas: ${JSON.stringify(estan)}`);
    await shot(pa, 's31-01-sus-lecturas');

    // 5. Cada pestaña enseña lo suyo y no lo de las otras.
    const comprobar = async (query, debe, noDebe) => {
      await pa.goto(`${BASE}/perfil/${bob}${query}`, { waitUntil: 'networkidle' });
      await pa.waitForTimeout(1500);
      const t = await pa.locator('main').first().innerText();
      const tiene = t.toLowerCase().includes(debe.toLowerCase());
      const cuela = noDebe.some((n) => t.toLowerCase().includes(n.toLowerCase()));
      return { tiene, cuela, t };
    };

    const lecturas = await comprobar('', 'Rayuela', ['Patria', 'sombra del viento']);
    console.log(`5. Sus lecturas -> Rayuela: ${lecturas.tiene}, se cuela otro: ${lecturas.cuela}`);
    if (!lecturas.tiene || lecturas.cuela) throw new Error('Sus lecturas mal filtrada');

    const pendientes = await comprobar('?estado=pendientes', 'Patria', ['Rayuela', 'sombra del viento']);
    console.log(`   Pendientes -> Patria: ${pendientes.tiene}, se cuela otro: ${pendientes.cuela}`);
    if (!pendientes.tiene || pendientes.cuela) throw new Error('Pendientes mal filtrada');
    await shot(pa, 's31-02-pendientes');

    const quiere = await comprobar('?estado=quiere', 'sombra del viento', ['Rayuela', 'Patria']);
    console.log(`   Los quiere -> La sombra del viento: ${quiere.tiene}, se cuela otro: ${quiere.cuela}`);
    if (!quiere.tiene || quiere.cuela) throw new Error('Los quiere mal filtrada');
    await shot(pa, 's31-03-los-quiere');

    // 6. Y sigue pudiéndose añadir desde la biblioteca ajena. Desde el
    //    17-12-2026 son dos: "Lo he leído" (al formulario) y "Me lo apunto"
    //    (de un toque), en lugar del antiguo "+ Añadir".
    // Los dos botones viven DENTRO del modal del libro desde el 28-12-2026
    // (§12): una rejilla de nueve libros con dos botones cada uno son
    // dieciocho pildoras en pantalla. Antes colgaban de la tarjeta.
    await pa.locator('main li button').first().click();
    const modalAjena = pa.locator('dialog[open]');
    await modalAjena.waitFor({ state: 'visible', timeout: 20000 });
    const anadirDesdeAjena = await modalAjena.locator('button:has-text("Me lo apunto")').count();
    const leidoDesdeAjena = await modalAjena.locator('button:has-text("Lo he leído")').count();
    console.log(
      `6. sigue pudiendo llevárselo: apuntar=${anadirDesdeAjena > 0}, leído=${leidoDesdeAjena > 0}`
    );
    if (anadirDesdeAjena === 0 || leidoDesdeAjena === 0) {
      throw new Error('Faltan los botones de llevarse el libro en la biblioteca ajena');
    }

    // 7. QUE VE UNA DESCONOCIDA, que es justo lo que cambio el 01-01-2027.
    // Esta prueba decia "no ve nada de esto", y era la regla de cuando todo
    // vinculo era mutuo (§4.6). Desde la apertura (§4.24) un perfil nace
    // PUBLICO y su biblioteca se ve sin seguir a nadie: eso es lo buscado,
    // no una fuga. Lo que hay que probar ahora son las dos caras.
    const pc = await ctx();
    await registrar(pc, `tab_c_${rand}`);
    await pc.goto(`${BASE}/perfil/${bob}`, { waitUntil: 'networkidle' });
    await pc.waitForTimeout(2000);
    const publico = await pc.locator('main').first().innerText();
    const loVe = /Rayuela|Patria|sombra del viento/i.test(publico);
    console.log(`7. con el perfil público, una desconocida SÍ ve su biblioteca: ${loVe}`);
    if (!loVe) throw new Error('Un perfil público no enseña su biblioteca a un desconocido');
    await shot(pc, 's31-04-desconocida-publico');

    // 8. Y en privado deja de verla: el interruptor tiene que significar algo.
    await perfilPrivado(pb, BASE);
    await pc.goto(`${BASE}/perfil/${bob}`, { waitUntil: 'networkidle' });
    await pc.waitForTimeout(2000);
    const privado = await pc.locator('main').first().innerText();
    const filtra = !/Rayuela|Patria|sombra del viento/i.test(privado);
    console.log(`8. con el perfil privado, deja de verla: ${filtra}`);
    if (!filtra) throw new Error('Una desconocida está viendo la biblioteca de un perfil PRIVADO');
    await shot(pc, 's31-05-desconocida-privado');

    console.log('\nOK: la biblioteca de un contacto va en tres pestañas y cada libro cae en la suya.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR31-ana');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
