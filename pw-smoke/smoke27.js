// Notificaciones: solicitud, aceptación, reacción y "me lo apunto".

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');
const { seguirA, aceptarSeguidor, perfilPrivado } = require('./seguir-a');
const { pulsarEnLibro } = require('./accion-de-libro');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `not_a_${rand}`;
const bob = `not_b_${rand}`;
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
  const avisos = async (page) => {
    await page.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    return page.locator('main').first().innerText();
  };

  let pa, pb;
  try {
    pa = await ctx();
    pb = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    console.log('1. dos cuentas creadas');

    // 1b. Bob pone su perfil en privado. Desde el 01-01-2027 (§4.24) seguir a
    // un perfil PUBLICO se acepta al insertar, asi que no habria solicitud que
    // atender y los pasos 3 y 4 no probarian nada. Con el perfil privado el
    // trigger deja el seguimiento en 'pending', que es lo que aqui se prueba.
    await perfilPrivado(pb, BASE);
    console.log('1b. Bob pone su perfil en privado');

    // 2. Sin nada, la pestaña existe y está vacía.
    const vacio = await avisos(pa);
    console.log(`2. la pestaña existe y está vacía: ${vacio.includes('Aquí te avisamos')}`);
    await shot(pa, 's27-01-avisos-vacio');
    if (!vacio.includes('Aquí te avisamos')) throw new Error('No está la pestaña de avisos');

    // 3. Ana usa el enlace de invitacion de Bob: como su perfil es privado,
    // el seguimiento queda PENDIENTE y a Bob le llega la solicitud.
    //
    // El texto cambio el 01-01-2027: decia "solicitud de contacto" y ahora
    // dice "te ha pedido seguirte". Se reescribe, no se silencia.
    await pa.goto(`${BASE}/i/${bob}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const deBob = await avisos(pb);
    console.log(`3. a Bob le avisa la solicitud: ${deBob.includes('pedido seguirte')}`);
    console.log(`   con el nombre de quien la manda: ${deBob.includes(ana)}`);
    await shot(pb, 's27-02-solicitud');
    if (!deBob.includes('pedido seguirte')) throw new Error('No avisa de la solicitud');

    // 4. Bob acepta desde la pestana de solicitudes: a Ana le avisa.
    await aceptarSeguidor(pb, BASE, ana);
    await pb.waitForTimeout(1500);
    const deAna = await avisos(pa);
    console.log(`4. a Ana le avisa que la han aceptado: ${deAna.includes('aceptado tu solicitud')}`);
    if (!deAna.includes('aceptado tu solicitud')) throw new Error('No avisa de la aceptación');

    // 4b. Y al reves, con el perfil de Ana publico, seguirla NO pide permiso:
    // entra al momento y el aviso es del tipo 'seguidor', que es nuevo del
    // 01-01-2027 y es el caso corriente desde la apertura. Sin probarlo aqui,
    // el unico aviso que se comprueba es el que casi nadie vera.
    await seguirA(pb, BASE, ana);
    await pb.waitForTimeout(1500);
    const seguidor = await avisos(pa);
    console.log(`4b. a Ana le avisa el seguidor nuevo: ${seguidor.includes('empezado a seguirte')}`);
    if (!seguidor.includes('empezado a seguirte')) throw new Error('No avisa del seguidor');

    // 5. Bob comparte un alta; Ana reacciona: a Bob le avisa.
    await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa.locator('button[aria-label="Me gusta"]').locator('visible=true').first().click();
    await pa.waitForTimeout(2500);
    const trasReaccion = await avisos(pb);
    // Desde el 15-12-2026 el aviso dice QUÉ reacción fue, no "ha reaccionado".
    console.log(`5. a Bob le avisa la reacción: ${trasReaccion.includes('también le gusta')}`);
    await shot(pb, 's27-03-reaccion');
    if (!trasReaccion.includes('también le gusta')) throw new Error('No avisa de la reacción');

    // 6. Ana se apunta el libro desde el feed: a Bob le avisa.
    //
    // Desde el 28-12-2026 los dos botones de biblioteca viven DENTRO del modal
    // del libro (§12), no colgando de la tarjeta. Antes se pulsaban a pelo.
    await pa.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const tarjeta = pa.locator('li[id^="ev-"]').first();
    await tarjeta.waitFor({ timeout: 20000 });
    // "Me lo apunto" es una accion de servidor y NO navega, asi que ni
    // waitForURL ni networkidle sirven: resuelven al instante. La senal buena
    // es su POST.
    const guardado = pa.waitForResponse(
      (r) => r.request().method() === 'POST' && r.status() < 400,
      { timeout: 30000 },
    );
    await pulsarEnLibro(pa, tarjeta, 'Me lo apunto');
    await guardado;
    await pa.waitForTimeout(2000);
    const trasApuntar = await avisos(pb);
    console.log(`6. a Bob le avisa que se lo han apuntado: ${trasApuntar.includes('apuntado')}`);
    await shot(pb, 's27-04-apuntado');
    if (!trasApuntar.includes('apuntado')) throw new Error('No avisa de "me lo apunto"');

    // 7. Al volver a entrar ya no salen como nuevas.
    const sinLeer1 = await pb.locator('[aria-label="Sin leer"]').count();
    await pb.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const sinLeer2 = await pb.locator('[aria-label="Sin leer"]').count();
    console.log(`7. se marcan como leídas: ${sinLeer1} → ${sinLeer2}`);
    if (sinLeer2 !== 0) throw new Error('No se marcan como leídas');

    // 8. Nadie ve las notificaciones de otro.
    const deAnaFinal = await avisos(pa);
    console.log(`8. Ana no ve las de Bob: ${!deAnaFinal.includes('apuntado')}`);
    if (deAnaFinal.includes('se ha apuntado')) throw new Error('Ana ve notificaciones de Bob');

    console.log('\nOK: avisos de solicitud, aceptación, reacción y "me lo apunto".');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (pa) await shot(pa, 'ERROR27-ana');
    if (pb) await shot(pb, 'ERROR27-bob');
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
