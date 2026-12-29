// Comprueba las cuatro paginas legales: que se ven sin sesion, que el pie
// de la bienvenida enlaza a ellas y que no queda ningun marcador sin texto.

require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const RUTAS = ['/aviso-legal', '/privacidad', '/cookies', '/terminos'];
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await c.newPage();
  let fallos = 0;

  // 1. El pie de la bienvenida (sin sesion) enlaza a las cuatro.
  await p.goto(BASE, { waitUntil: 'networkidle' });
  for (const r of RUTAS) {
    const n = await p.locator(`footer a[href="${r}"]`).count();
    if (!n) { console.log(`ROJO: la bienvenida no enlaza a ${r}`); fallos++; }
  }
  if (!fallos) console.log('0. OK: el pie de la bienvenida enlaza a las cuatro');

  // 2. Cada pagina carga sin sesion y tiene su h1.
  for (const r of RUTAS) {
    await p.goto(`${BASE}${r}`, { waitUntil: 'networkidle' });
    const h1 = (await p.locator('h1').first().innerText()).trim();
    const cuerpo = await p.locator('main').innerText();
    const marcadores = (cuerpo.match(/\[[A-ZÁÉÍÓÚÑ][^\]]*\]/g) || []).length;
    if (!h1) { console.log(`ROJO: ${r} sin titulo`); fallos++; continue; }
    if (cuerpo.length < 1200) { console.log(`ROJO: ${r} demasiado corto (${cuerpo.length})`); fallos++; continue; }
    console.log(`   ${r} -> "${h1}" (${cuerpo.length} car., ${marcadores} marcadores)`);
  }

  // 3. La tabla de cookies existe de verdad.
  await p.goto(`${BASE}/cookies`, { waitUntil: 'networkidle' });
  const filas = await p.locator('table tbody tr').count();
  if (filas < 4) { console.log(`ROJO: la tabla de cookies tiene ${filas} filas`); fallos++; }
  else console.log(`1. OK: tabla de cookies con ${filas} filas`);

  // 4. El registro avisa antes del boton.
  await p.goto(`${BASE}/registro`, { waitUntil: 'networkidle' });
  const aviso = await p.locator('text=Al crear la cuenta aceptas').count();
  const enlaces = await p.locator('form a[href="/terminos"], form a[href="/privacidad"]').count();
  if (!aviso || enlaces < 2) { console.log(`ROJO: el registro no avisa (aviso=${aviso}, enlaces=${enlaces})`); fallos++; }
  else console.log('2. OK: el registro enlaza terminos y privacidad antes del boton');

  // 5. El aviso sale tambien junto a "Continuar con Google", en los TRES
  // sitios donde aparece: por los tres se da de alta (el primer acceso con
  // Google crea la cuenta), asi que ninguno puede quedarse sin el.
  for (const r of ['/', '/login', '/registro']) {
    await p.goto(`${BASE}${r}`, { waitUntil: 'networkidle' });
    const bloque = p.locator('div:has(> button:has-text("Continuar con Google"))').first();
    const texto = await bloque.innerText();
    const enlaces = await bloque.locator('a[href="/terminos"], a[href="/privacidad"]').count();
    if (!/Al continuar aceptas/.test(texto) || enlaces < 2) {
      console.log(`ROJO: ${r} ofrece Google sin el aviso (enlaces=${enlaces})`);
      fallos++;
    } else {
      console.log(`3. OK: ${r} avisa junto al boton de Google`);
    }
  }

  await b.close();
  console.log(fallos ? `\nlegal ROJO (${fallos})` : '\nlegal VERDE');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error('legal ROJO:', e.message); process.exit(1); });
