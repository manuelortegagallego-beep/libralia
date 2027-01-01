// Los nombres llevan al perfil, y el perfil de un desconocido se presenta
// (15-12-2026, rama perfil_publico).
//
// Antes: en una notificación de alguien que no es contacto tuyo el nombre no
// se podía leer (profiles_select solo deja ver el perfil de tus contactos), así
// que el aviso decía "Alguien" y no había a dónde enlazar. Y al llegar a su
// perfil solo salía su @usuario.
//
// Ahora `tarjetas_de_perfil` (security definer, acotada) da nombre, usuario y
// bio, así que el aviso dice quién fue, su nombre lleva a su perfil, y el
// perfil presenta a esa persona con su bio y el botón de añadir contacto.
// La FOTO sigue sin verse a propósito: eso es tocar las políticas de storage.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const anadirDesdeBuscar = require('./anadir-desde-buscar');

const { seguirA, perfilPrivado } = require('./seguir-a');
const { registrar: altaDeCuenta } = require('./registrar');
const BASE = process.env.BASE || 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 7);
const ana = `tar_a_${rand}`;
const bob = `tar_b_${rand}`;
const cris = `tar_c_${rand}`;
const BIO_CRIS = 'Leo ensayo y novela negra';
const shots = [];
const errores = [];

// Ruido del modo desarrollo: React mide los segmentos en el performance track
// y a veces el navegador rechaza la medida. Solo existe en las builds de
// desarrollo de React, no en producción. Se ignora este mensaje y nada más.
const RUIDO_DE_DESARROLLO = /Failed to execute 'measure' on 'Performance'/;

(async () => {
  const browser = await chromium.launch();
  const ctx = async () => {
    const c = await browser.newContext({ viewport: { width: 420, height: 900 } });
    const p = await c.newPage();
    const anotar = (t) => {
      if (!RUIDO_DE_DESARROLLO.test(t)) errores.push(t.slice(0, 180));
    };
    p.on('console', (m) => m.type() === 'error' && anotar(m.text()));
    p.on('pageerror', (e) => anotar(String(e)));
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
  const hacerContacto = async (pInvitado, pDuenyo, invitado, destino) => {
    // Desde la apertura (§4.24) un perfil nace PUBLICO, asi que seguir se
    // acepta al insertar y NO hay nada que aceptar: el boton que esperaba
    // esta prueba no existe. Se siguen los DOS para conservar el vinculo
    // mutuo que daba por hecho.
    await seguirA(pInvitado, BASE, destino);
    await seguirA(pDuenyo, BASE, invitado);
  };
  const comentarEnFeed = async (page, texto) => {
    await page.goto(`${BASE}/actividad`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    const boton = page
      .locator('button:has-text("Comentar"), button:has-text("Añadir un comentario")')
      .locator('visible=true')
      .first();
    await boton.waitFor({ timeout: 20000 });
    await boton.click();
    await page.locator('textarea[id^="comentario-"]').locator('visible=true').first().fill(texto);
    await page.locator('button:has-text("Publicar")').locator('visible=true').first().click();
    await page.waitForTimeout(2500);
  };

  let pa, pb, pc;
  try {
    pa = await ctx();
    pb = await ctx();
    pc = await ctx();
    await registrar(pa, ana);
    await registrar(pb, bob);
    await registrar(pc, cris);
    console.log('1. tres cuentas creadas');

    // Cris se pone una bio: es lo que antes no podía leer un desconocido.
    await pc.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await pc.waitForSelector('textarea', { timeout: 20000 });
    await pc.locator('textarea').locator('visible=true').first().fill(BIO_CRIS);
    await pc.locator('button:has-text("Guardar")').locator('visible=true').first().click();
    await pc.waitForTimeout(2500);
    console.log('2. Cris escribe su bio');

    // Bob comparte un alta.
    await anadirDesdeBuscar(pb, BASE, 'Patria Aramburu', 'pendiente');
    console.log('3. Bob comparte un alta');

    // Ana y Cris son contactos de Bob, pero NO entre ellas.
    await hacerContacto(pa, pb, ana, bob);
    await hacerContacto(pc, pb, cris, bob);
    console.log('4. Ana y Cris son contactos de Bob, pero no entre ellas');

    await comentarEnFeed(pa, 'A mi me gusto mucho');
    await comentarEnFeed(pc, 'Pues a mi se me hizo largo');
    console.log('5. las dos comentan en el evento de Bob');

    // 6. El aviso de Ana ya dice QUIÉN fue, no "Alguien".
    await pa.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    let texto = await pa.locator('main').first().innerText();
    const diceQuien = texto.includes(cris) && !texto.includes('Alguien');
    console.log(`6. el aviso dice quién comentó y ya no dice "Alguien": ${diceQuien}`);
    if (!diceQuien) throw new Error(`Sigue sin decir quién: ${texto.slice(0, 400)}`);
    await shot(pa, 's40-01-aviso-con-nombre');

    // 7. Y ese nombre lleva a su perfil.
    const alPerfil = pa.locator(`a[href="/perfil/${cris}"]`).locator('visible=true').first();
    await alPerfil.waitFor({ timeout: 10000 });
    console.log('7. el nombre del aviso enlaza a su perfil: true');

    // 8. El destino del aviso sigue estando, con su propio enlace.
    const verConversacion = await pa
      .locator('a:has-text("Ver la conversación")')
      .locator('visible=true')
      .count();
    console.log(`8. el aviso conserva el enlace a la conversación: ${verConversacion > 0}`);
    if (verConversacion === 0) throw new Error('Se ha perdido el enlace al hilo');

    // 9. Al llegar al perfil, Cris se presenta: nombre, @usuario y bio.
    await alPerfil.click();
    await pa.waitForURL(new RegExp(`/perfil/${cris}`), { timeout: 20000 });
    await pa.waitForTimeout(2500);
    texto = await pa.locator('main').first().innerText();
    const sePresenta = texto.includes(cris) && texto.includes(BIO_CRIS);
    console.log(`9. el perfil de un desconocido presenta su bio: ${sePresenta}`);
    if (!sePresenta) throw new Error(`No se presenta: ${texto.slice(0, 400)}`);
    await shot(pa, 's40-02-perfil-con-bio');

    // 10. Con el perfil PRIVADO su biblioteca sigue tapada, y se le puede
    // seguir. La "tarjeta minima" de §4.17 dejo de ser lo normal el
    // 01-01-2027: desde la apertura un perfil nace publico y ensena su
    // biblioteca, asi que esto es ahora lo que se ve de un perfil privado al
    // que no sigues. Y el boton dejo de llamarse "Añadir contacto" (§4.24).
    await perfilPrivado(pc, BASE);
    await pa.reload({ waitUntil: 'networkidle' });
    await pa.waitForTimeout(2000);
    texto = await pa.locator('main').first().innerText();
    const puedePedir = await pa.locator('button:has-text("Seguir")').count();
    const sinBiblioteca =
      !texto.includes('Sus lecturas') && !texto.includes('Los quiere');
    console.log(`10. con el perfil privado su biblioteca sigue tapada y se le puede seguir: ${sinBiblioteca && puedePedir > 0}`);
    if (!sinBiblioteca || puedePedir === 0) {
      throw new Error(`Enseña de más o falta el botón: ${texto.slice(0, 400)}`);
    }

    // 11. La foto NO se enseña: eso sigue dependiendo de las políticas de
    // storage, que no se han tocado. Debe quedar el monograma.
    const fotos = await pa.locator('main img[src*="avatars"]').count();
    console.log(`11. la foto de un desconocido sigue sin verse: ${fotos === 0}`);
    if (fotos !== 0) throw new Error('Se está enseñando una foto que no debería');

    // 12. Con la caja de responder abierta, el textarea tiene que seguir
    // ocupando el ancho de la tarjeta: va en la misma línea que el enlace y
    // podría quedarse estrecho.
    await pa.goto(`${BASE}/actividad?tab=avisos`, { waitUntil: 'networkidle' });
    await pa.waitForTimeout(2500);
    await pa.locator('button:has-text("Responder")').locator('visible=true').first().click();
    await pa.waitForTimeout(800);
    const caja = pa.locator('textarea[id^="responder-"]').locator('visible=true').first();
    const anchoCaja = (await caja.boundingBox())?.width ?? 0;
    const anchoTarjeta = (await pa.locator('li').first().boundingBox())?.width ?? 1;
    const proporcion = anchoCaja / anchoTarjeta;
    console.log(`12. la caja de responder ocupa el ancho (${Math.round(proporcion * 100)}%): ${proporcion > 0.8}`);
    if (proporcion <= 0.8) {
      throw new Error(`La caja se queda estrecha: ${Math.round(proporcion * 100)}% de la tarjeta`);
    }
    await shot(pa, 's40-03-respondiendo');

    if (errores.length) throw new Error(`Errores de consola: ${errores.join(' | ')}`);

    console.log('\nOK: los nombres llevan al perfil y el perfil de un desconocido se presenta.');
    console.log(`ana: ${ana} | bob: ${bob} | cris: ${cris}`);
    console.log(`screenshots: ${shots.join(', ')}`);
  } catch (e) {
    console.log(`\nFALLO: ${e.message}`);
    if (errores.length) console.log(`consola: ${errores.join(' | ')}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
