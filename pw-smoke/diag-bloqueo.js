// ¿Se puede deshacer un bloqueo desde la app? (16-12-2026)
//
// Sospecha: al bloquear, can_view corta profiles_select, y tanto
// find_user_by_username como tarjetas_de_perfil excluyen a los bloqueados,
// así que /perfil/<quien-sea> no encuentra a nadie y el botón "Desbloquear"
// —que vive en la rama donde el perfil SÍ se encuentra— queda inalcanzable.
//
// Dos cuentas nuevas, se hacen contactas, A bloquea a B y A vuelve al perfil.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const pedirContacto = require('./pedir-contacto');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = () => Math.random().toString(36).slice(2, 7);
const A = `bloa_${rand()}`;
const B = `blob_${rand()}`;

const registrar = async (ctx, usuario) => {
  const p = await ctx.newPage();
  await altaDeCuenta(p, BASE, { username: usuario, email: `${usuario}@gmail.com`, password: 'ClaveSegura123' });
  return p;
};

(async () => {
  const browser = await chromium.launch();
  try {
    const ctxA = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const ctxB = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const pa = await registrar(ctxA, A);
    const pb = await registrar(ctxB, B);
    console.log(`cuentas: ${A} y ${B}`);

    // A pide contacto a B; B acepta.
    await pedirContacto(pa, BASE, B, { timeout: 25000 });
    await pa.waitForTimeout(1000);
    console.log(`   A tras enviar: ${pa.url()}`);
    await pb.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2500);
    const loDeB = await pb.locator('main').first().innerText();
    console.log(`   B ve en solicitudes: ${JSON.stringify(loDeB.slice(0, 200))}`);
    // Con la solicitud pendiente, profiles_select ya deja ver el perfil
    // (has_contact_request), que es lo que hace falta para poder bloquear.
    await pb.goto(`${BASE}/perfil/${A}`, { waitUntil: 'networkidle' });
    await pb.waitForTimeout(2000);
    const aceptar = await pb.locator('button:has-text("Aceptar")').count();
    if (aceptar > 0) {
      await pb.locator('button:has-text("Aceptar")').first().click();
      await pb.waitForTimeout(3000);
      console.log('son contactos');
    } else {
      console.log('se queda en solicitud pendiente (basta para el caso)');
    }

    // A entra en el perfil de B y lo bloquea.
    await pa.goto(`${BASE}/perfil/${B}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    const hayBloquear = await pa.locator('button:has-text("Bloquear")').count();
    console.log(`1. el perfil ofrece "Bloquear": ${hayBloquear > 0}`);
    if (hayBloquear === 0) {
      console.log('   TEXTO:', (await pa.locator('main').first().innerText()).slice(0, 300));
      throw new Error('no se puede bloquear desde el perfil');
    }
    await pa.locator('button:has-text("Bloquear")').locator('visible=true').first().click();
    await pa.waitForTimeout(3500);
    console.log(`2. tras bloquear, A acaba en: ${pa.url()}`);

    // La pregunta: ¿puede A deshacerlo?
    await pa.goto(`${BASE}/perfil/${B}`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    const texto = await pa.locator('main').first().innerText();
    const hayDesbloquear = await pa.locator('button:has-text("Desbloquear")').count();
    console.log(`3. el perfil de alguien a quien has bloqueado ofrece "Desbloquear": ${hayDesbloquear > 0}`);
    console.log(`   lo que se ve: ${JSON.stringify(texto.slice(0, 220))}`);
    await pa.screenshot({ path: `${DIR}/diag-bloqueo.png`, fullPage: true });

    // ¿Y aparece en alguna lista de Contactos?
    for (const tab of ['', '?tab=solicitudes', '?tab=mensajes']) {
      await pa.goto(`${BASE}/contactos${tab}`, { waitUntil: 'networkidle' });
      await pa.waitForTimeout(1500);
      const t = await pa.locator('main').first().innerText();
      console.log(`4. /contactos${tab || ' (tus contactos)'}: ¿menciona a ${B}? ${t.includes(B)}`);
    }

    console.log(`\nCaptura: ${DIR}/diag-bloqueo.png`);
  } catch (e) {
    console.log(`ERROR: ${e.message}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
