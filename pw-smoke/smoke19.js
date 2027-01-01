// Invitar a un amigo + recuperar contraseña.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 7);
const anfitrionU = `inv_a_${rand}`;
const amigoU = `inv_b_${rand}`;
const otroU = `inv_c_${rand}`;
const dir = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const shots = [];
const errores = [];

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text().slice(0, 160)));
    return p;
  };
  const anfitrion = await ctx();
  const amigo = await ctx();
  const otro = await ctx();

  const shot = async (page, nombre) => {
    const ruta = `${dir}/${nombre}.png`;
    await page.screenshot({ path: ruta, fullPage: true });
    shots.push(ruta);
  };

  const registrar = async (page, u) => {
    await altaDeCuenta(page, BASE, { username: u, email: `${u}@gmail.com`, password: 'ClaveSegura123' });
  };

  try {
    // 1. El anfitrión se registra y abre el modal de invitar desde Contactos.
    await registrar(anfitrion, anfitrionU);
    await anfitrion.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    await anfitrion.waitForSelector('button:has-text("Invita a un amigo")', { timeout: 15000 });
    await anfitrion.click('button:has-text("Invita a un amigo")');
    await anfitrion.waitForSelector('dialog[open]', { timeout: 10000 });
    const enlace = (await anfitrion.locator('dialog p.break-all').innerText()).trim();
    const wa = await anfitrion.locator('dialog a[href^="https://wa.me/"]').getAttribute('href');
    console.log('1. enlace:', enlace);
    console.log('   whatsapp:', decodeURIComponent(wa.replace('https://wa.me/?text=', '')));
    if (!enlace.endsWith(`/i/${anfitrionU}`)) throw new Error('El enlace no acaba en /i/{usuario}');
    await shot(anfitrion, 's19-01-modal-invitar');
    await anfitrion.click('dialog button:has-text("Cerrar")');

    // 2. El amigo abre el enlace sin sesión: debe acabar en el registro con aviso.
    await amigo.goto(enlace, { waitUntil: 'networkidle' });
    console.log('2. destino del enlace:', amigo.url().replace(BASE, ''));
    const avisoTexto = await amigo.locator('main').first().innerText();
    console.log('   avisa de quién invita:', avisoTexto.includes(`@${anfitrionU} te ha invitado`));
    await shot(amigo, 's19-02-registro-con-invitacion');

    // 3. Se registra: la solicitud debe salir sola.
    await amigo.fill('#username', amigoU);
    await amigo.fill('#email', `${amigoU}@gmail.com`);
    await amigo.fill('#password', 'ClaveSegura123');
    await Promise.all([
      amigo.waitForURL(BASE + '/', { timeout: 20000 }),
      amigo.click('button[type="submit"]'),
    ]);
    await amigo.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await amigo.waitForTimeout(1500);
    const delAmigo = await amigo.locator('main').first().innerText();
    console.log('3. el amigo ve su solicitud enviada:', delAmigo.includes(anfitrionU));

    // 4. El anfitrión la recibe.
    await anfitrion.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await anfitrion.waitForTimeout(1500);
    const delAnfitrion = await anfitrion.locator('main').first().innerText();
    const recibida =
      delAnfitrion.includes('Recibidas') && delAnfitrion.includes(amigoU);
    console.log('4. al anfitrión le llega la solicitud:', recibida);
    if (!recibida) throw new Error('La solicitud de contacto no ha llegado');
    await shot(anfitrion, 's19-03-solicitud-recibida');

    // 5. Alguien que YA tiene sesión pincha el enlace: solicitud directa.
    await registrar(otro, otroU);
    await otro.goto(enlace, { waitUntil: 'networkidle' });
    await otro.waitForTimeout(2000);
    console.log('5. con sesión, el enlace lleva a:', otro.url().replace(BASE, ''));
    await otro.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await otro.waitForTimeout(1500);
    console.log(
      '   y deja la solicitud enviada:',
      (await otro.locator('main').first().innerText()).includes(anfitrionU)
    );

    // 6. El botón sale en Actividad mientras haya menos de 10 contactos.
    await anfitrion.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await anfitrion.waitForTimeout(1500);
    console.log(
      '6. Actividad ofrece invitar (0 contactos):',
      (await anfitrion.locator('button:has-text("Invita a un amigo")').count()) > 0
    );
    await shot(anfitrion, 's19-04-actividad-con-invitar');

    // 7. Recuperar contraseña: el enlace está en el login y la pantalla responde.
    const anon = await ctx();
    await anon.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    const hayEnlace = await anon.locator('a:has-text("¿Has olvidado la contraseña?")').count();
    console.log('\n7. el login ofrece recuperar:', hayEnlace > 0);
    await anon.click('a:has-text("¿Has olvidado la contraseña?")');
    await anon.waitForURL(`${BASE}/recuperar`, { timeout: 15000 });
    await shot(anon, 's19-05-recuperar');
    // NO se envía el formulario: mandaría un correo de verdad por el
    // remitente compartido de Supabase, y ya nos han avisado por abusar de
    // esa cuota (14-12-2026). Se comprueba que la pantalla está y que el
    // campo acepta el email; el envío se prueba a mano cuando haga falta.
    await anon.fill('#email', `${anfitrionU}@gmail.com`);
    console.log('   el formulario acepta el email, no se envía (no gastar cuota de correo)');

    // 8. /cuenta/clave sin sesión avisa de enlace caducado.
    const anon2 = await ctx();
    await anon2.goto(`${BASE}/cuenta/clave`, { waitUntil: 'networkidle' });
    await anon2.waitForTimeout(1500);
    console.log(
      '8. /cuenta/clave sin sesión avisa:',
      (await anon2.locator('main').first().innerText()).includes('Ese enlace ya no vale')
    );

    // 9. Con sesión, el formulario funciona y la contraseña nueva sirve.
    await anfitrion.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await anfitrion.waitForSelector('a:has-text("Cambiar mi contraseña")', { timeout: 15000 });
    await anfitrion.click('a:has-text("Cambiar mi contraseña")');
    await anfitrion.waitForURL(`${BASE}/cuenta/clave`, { timeout: 15000 });
    await anfitrion.fill('#password', 'OtraClave456');
    await anfitrion.fill('#password2', 'OtraClave456');
    await Promise.all([
      anfitrion.waitForURL(/\/\?clave=cambiada$/, { timeout: 20000 }),
      anfitrion.click('button:has-text("Guardar contraseña")'),
    ]);
    console.log('9. contraseña cambiada, vuelve a:', anfitrion.url().replace(BASE, ''));

    const comprobar = await ctx();
    await comprobar.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await comprobar.fill('#email', `${anfitrionU}@gmail.com`);
    await comprobar.fill('#password', 'OtraClave456');
    await Promise.all([
      comprobar.waitForURL(BASE + '/', { timeout: 20000 }),
      comprobar.click('button[type="submit"]'),
    ]);
    console.log('   y entra con ella:', comprobar.url() === BASE + '/');

    console.log('\nOK: invitaciones y recuperar contraseña funcionaron.');
    console.log('screenshots:', shots.join(', '));
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
  } catch (err) {
    console.log('FALLO:', err.message);
    if (errores.length) console.log('CONSOLE ERRORS:', JSON.stringify(errores.slice(0, 5), null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
