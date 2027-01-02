// smoke57: avisos push (21-12-2026, CLAUDE.md §4.15).
//
// LO QUE ESTA PRUEBA NO PUEDE PROBAR, dicho antes que nada: que suene un
// telefono. Hace falta un servicio push de verdad (el de Google, el de Apple)
// y un aparato. Y tampoco se puede fingir uno en local: web-push EXIGE que el
// endpoint sea https, asi que un servidor en claro al que apuntar no sirve
// —se intento y da EPROTO—. Montar uno con certificado propio obligaria a
// arrancar un Next aparte que se fiara de el, y eso es mas maquinaria que
// prueba. Lo que queda fuera por eso: el cifrado de la carga, la firma VAPID
// y el borrado de una suscripcion que conteste 410. Las tres son de web-push,
// no nuestras, salvo la ultima.
//
// LO QUE SI PRUEBA, que es todo lo que decidimos nosotros:
//   1. La puerta: /api/push rechaza a quien no trae el secreto, lo trae mal,
//      o lo trae del mismo largo (que es lo que la comparacion de tiempo
//      constante tiene que seguir rechazando).
//   2. Un id que no existe no manda nada y no revienta.
//   3. Un mensaje directo de verdad crea su notificacion de tipo "mensaje".
//   4. Sin ningun aparato apuntado, no se manda nada y se dice por que.
//   5. Un aparato ILOCALIZABLE no se borra. Es la regla que mas duele
//      equivocar: solo un 404 o un 410 —"este navegador ya no existe"— pueden
//      borrar una suscripcion. Si un corte de red bastara, un rato sin
//      cobertura dejaria sordo a alguien para siempre y sin avisar.
//   6. La seccion para activarlos sale en Mi cuenta, con su boton.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const crypto = require('crypto');
const fs = require('fs');
const { seguirA } = require('./seguir-a');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const A = `push_a${rand}`, B = `push_b${rand}`;
const password = 'ClaveSegura123';
const TEXTO = `Te escribo para probar el timbre ${rand}`;

const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^"|"$/g, '');
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const fallos = [];
const bien = (ok, t) => { console.log(`${ok ? 'OK  ' : 'FALLO'} ${t}`); if (!ok) fallos.push(t); };

// Un navegador suscrito es una clave publica ECDH P-256 y 16 bytes de sal:
// exactamente esto es lo que entrega pushManager.subscribe().
function claves() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    p256dh: ecdh.getPublicKey().toString('base64url'),
    auth: crypto.randomBytes(16).toString('base64url'),
  };
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  let perfilA = null;

  async function registrar(u) {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: password });
    await page.waitForSelector(`text=Hola, ${u}`);
  }
  async function logout() {
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'domcontentloaded' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login');
  }
  async function login(u) {
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('#email', `${u}@gmail.com`);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(BASE + '/'), page.click('button[type="submit"]')]);
  }

  const post = (cabeceras, cuerpo) =>
    page.request.post(`${BASE}/api/push`, { headers: cabeceras, data: cuerpo });

  try {
    // ------------------------------------------------------ 1. la puerta
    let r = await post({ 'Content-Type': 'application/json' }, { notification_id: 'x' });
    bien(r.status() === 401, `1a. Sin secreto, 401 (fue ${r.status()})`);

    r = await post({ 'x-push-secret': 'no-es' }, { notification_id: 'x' });
    bien(r.status() === 401, `1b. Con el secreto mal, 401 (fue ${r.status()})`);

    r = await post({ 'x-push-secret': 'z'.repeat(env.PUSH_SECRET.length) }, { notification_id: 'x' });
    bien(r.status() === 401, `1c. Del mismo largo que el bueno, 401 (fue ${r.status()})`);

    const SEC = { 'x-push-secret': env.PUSH_SECRET, 'Content-Type': 'application/json' };

    // ------------------------------------------------- 2. id que no existe
    r = await post(SEC, { notification_id: '00000000-0000-0000-0000-0000000000ff' });
    let j = await r.json();
    bien(r.status() === 200 && j.enviados === 0 && j.motivo === 'sin fila',
      `2. Un id que no existe no manda nada y no revienta (${r.status()} ${JSON.stringify(j)})`);

    // --------------------------------------------------- 3. un mensaje real
    await registrar(A);
    await logout();
    await registrar(B);
    await seguirA(page, BASE, A);
    await logout();
    await login(A);
    // Y A sigue a B. NO sobra: escribir un mensaje exige seguimiento MUTUO
    // (`private.nos_seguimos`, §4.20), asi que con uno solo la conversacion
    // se lee pero no deja escribir y el campo #mensaje ni se pinta. Aqui se
    // aceptaba una solicitud; eso ya no existe con el perfil publico (§4.24).
    await seguirA(page, BASE, B);
    await logout();
    await login(B);
    await page.goto(`${BASE}/mensajes/${A}`, { waitUntil: 'networkidle' });
    await page.fill('#mensaje', TEXTO);
    await page.click('button:has-text("Enviar")');
    await page.waitForSelector(`text=${TEXTO}`, { timeout: 20000 });

    const { data: pa } = await db.from('profiles').select('id').eq('username', A).single();
    perfilA = pa;
    // Con reintentos: la pantalla puede pintar el mensaje un instante antes de
    // que el aviso sea visible desde otra conexion. Si de verdad no se crea,
    // esto agota y falla igual.
    let avisos = [];
    for (let i = 0; i < 10 && avisos.length === 0; i++) {
      const q = await db.from('notifications')
        .select('id, kind').eq('user_id', perfilA.id).eq('kind', 'mensaje');
      avisos = q.data || [];
      if (!avisos.length) await page.waitForTimeout(500);
    }
    bien(avisos.length === 1, `3. El mensaje deja UN aviso de tipo "mensaje" (${avisos.length})`);
    const avisoId = avisos[0].id;

    // -------------------------------------------------- 4. sin aparatos
    r = await post(SEC, { notification_id: avisoId });
    j = await r.json();
    bien(j.enviados === 0 && j.motivo === 'sin aparatos',
      `4. Sin ningun aparato apuntado, no se manda nada (${JSON.stringify(j)})`);

    // ------------------------------- 5. un aparato que no contesta SE QUEDA
    // El dominio no existe, asi que falla por DNS: ni 404 ni 410.
    const perdido = {
      endpoint: `https://no-existe-${rand}.libbook-pruebas.invalid/push/${rand}`,
      ...claves(),
    };
    const ins = await db.from('push_subscriptions').insert({ user_id: perfilA.id, ...perdido });
    bien(!ins.error, `5a. Se puede apuntar un aparato (${ins.error?.message ?? 'ok'})`);

    r = await post(SEC, { notification_id: avisoId });
    j = await r.json();
    bien(j.enviados === 0 && j.caducadas === 0,
      `5b. Un aparato ilocalizable no cuenta como entregado ni como caducado (${JSON.stringify(j)})`);

    const { data: quedan } = await db.from('push_subscriptions')
      .select('endpoint, last_ok_at').eq('user_id', perfilA.id);
    bien(quedan.length === 1,
      `5c. Y NO se borra: un corte de red no deja sordo a nadie (quedan ${quedan.length})`);
    bien(quedan[0] && quedan[0].last_ok_at === null,
      '5d. Ni se le pone last_ok_at, que no ha entregado nada');

    // --------------------------------------------------- 6. la pantalla
    await logout();
    await login(A);
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    const seccion = page.locator('h2', { hasText: /^Avisos/ });
    await seccion.first().waitFor({ timeout: 20000 }).catch(() => {});
    const hay = await seccion.count();
    bien(hay === 1, `6a. Mi cuenta tiene la seccion de avisos (${hay})`);

    // Chromium deniega las notificaciones por defecto, asi que este contexto
    // da el estado "denegado". NO es un fallo de la prueba: es uno de los
    // cuatro casos, y el unico que NO debe ofrecer boton, porque un "no" a
    // las notificaciones no se puede deshacer desde la pagina (hay que ir a
    // los ajustes del navegador). Si algun dia saliera boton ahi, pulsarlo no
    // haria nada y pareceria que la app esta rota.
    if (hay) {
      const titulo = await seccion.first().innerText();
      bien(/bloqueados/i.test(titulo), `6b. Sin permiso dice que estan bloqueados ("${titulo}")`);
      // Solo los botones DE ESA seccion: Mi cuenta tiene otros (cerrar
      // sesion, borrar la cuenta) y contarlos todos no diria nada.
      const boton = await page
        .locator('section')
        .filter({ has: page.locator('h2', { hasText: /^Avisos/ }) })
        .locator('button')
        .count();
      bien(boton === 0, `6c. Y NO ofrece boton, que no serviria de nada (${boton})`);
    }
    await page.screenshot({ path: `${DIR}/smoke57-denegado.png`, fullPage: true });

    // ------------------------------- 6d. y con el permiso dado, el boton
    // Chromium bajo automatizacion deja Notification.permission en "denied"
    // y NO hay forma de concederlo: ni grantPermissions por origen, ni
    // permissions en el contexto -- se probaron las tres y las tres dan
    // "denied". Asi que se finge el permiso concedido, que es el mismo
    // recurso que usa smoke37 para hacerse pasar por Safari. Lo que se prueba
    // asi es NUESTRO codigo —que con permiso la pantalla ofrece el boton— que
    // es lo unico nuestro que hay en este camino.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => {
      Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    });
    const p2 = await ctx.newPage();
    p2.setDefaultTimeout(60000);
    await p2.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await p2.fill('#email', `${A}@gmail.com`);
    await p2.fill('#password', password);
    await Promise.all([p2.waitForURL(BASE + '/'), p2.click('button[type="submit"]')]);
    await p2.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    const s2 = p2.locator('h2', { hasText: /^Avisos/ });
    await s2.first().waitFor({ timeout: 20000 }).catch(() => {});
    const t2 = (await s2.count()) ? await s2.first().innerText() : '(no sale)';
    bien(/en este dispositivo/i.test(t2), `6d. Con permiso, dice que es de ESTE aparato ("${t2}")`);
    const b2 = await p2.locator('button:has-text("Activar los avisos aquí")').count();
    bien(b2 === 1, `6e. Y ofrece activarlos (${b2})`);
    await p2.screenshot({ path: `${DIR}/smoke57-cuenta.png`, fullPage: true });
    await ctx.close();
  } catch (e) {
    bien(false, `EXCEPCION: ${e.message}`);
    await page.screenshot({ path: `${DIR}/smoke57-error.png`, fullPage: true }).catch(() => {});
  }

  // Lo apuntado a mano se quita a mano.
  if (perfilA) await db.from('push_subscriptions').delete().eq('user_id', perfilA.id);

  await browser.close();
  console.log(fallos.length ? `\nsmoke57 ROJO: ${fallos.length}` : '\nsmoke57 VERDE');
  process.exitCode = fallos.length ? 1 : 0;
})();
