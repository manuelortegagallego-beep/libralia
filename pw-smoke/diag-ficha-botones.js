// Reproduce el fallo reportado el 29-12-2026: al entrar en la ficha de un
// libro, mientras carga la sinopsis, "Compartir libro" y "Cómpralo" no
// responden; tras recargar (sinopsis ya guardada) sí.
// Ralentizamos la llamada a Google a proposito para abrir la ventana.
const { chromium } = require('playwright');
const { registrar } = require('./registrar');
const BASE = 'http://localhost:3000';
const SLUG = process.argv[2] || 'argo-espadas-de-bronce-i';
const rand = Math.random().toString(36).slice(2, 8);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('CONSOLA: ' + m.text().slice(0, 200)); });

  await registrar(page, BASE, {
    username: `prueba_${rand}`, email: `prueba_${rand}@gmail.com`, password: 'ClaveSegura123',
  });

  // Retrasa SOLO la peticion de Google Books, que es lo que hace esperar al Suspense.
  await ctx.route('**googleapis.com/books/**', async route => {
    await new Promise(r => setTimeout(r, 6000));
    await route.continue();
  });

  console.log('--- entrando en la ficha (sinopsis pendiente) ---');
  page.goto(`${BASE}/libros/${SLUG}`).catch(() => {});
  await page.waitForSelector('text=Cómpralo', { timeout: 30000 });
  await page.waitForTimeout(400);

  async function inspeccionar(nombre, selector) {
    const r = await page.evaluate(sel => {
      const el = document.querySelector(sel);
      if (!el) return { existe: false };
      const c = el.getBoundingClientRect();
      const x = c.left + c.width / 2, y = c.top + c.height / 2;
      const arriba = document.elementFromPoint(x, y);
      const describir = n => n ? `${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''}.${(typeof n.className === 'string' ? n.className : '').split(' ').slice(0, 3).join('.')}` : 'null';
      return {
        existe: true,
        rect: { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.width), h: Math.round(c.height) },
        enPantalla: c.top >= 0 && c.bottom <= window.innerHeight,
        elementoEnEsePunto: describir(arriba),
        esElMismo: arriba === el || el.contains(arriba),
        pointerEvents: getComputedStyle(el).pointerEvents,
        visibility: getComputedStyle(el).visibility,
        hayDialogAbierto: !!document.querySelector('dialog[open]'),
        scrollY: Math.round(window.scrollY),
      };
    }, selector);
    console.log(nombre, JSON.stringify(r));
    return r;
  }

  const comprarSel = 'a[href*="amazon"]';
  const compartirSel = 'button:has-text("Compartir")';
  await inspeccionar('PENDIENTE comprar  ', comprarSel);
  await inspeccionar('PENDIENTE compartir', 'button');

  // Intento real de clic sobre "Compartir libro" mientras la sinopsis carga.
  try {
    await page.click(compartirSel, { timeout: 3000 });
    await page.waitForTimeout(300);
    const abierto = await page.evaluate(() => !!document.querySelector('dialog[open]'));
    console.log('CLIC compartir (pendiente) -> dialog abierto:', abierto);
  } catch (e) {
    console.log('CLIC compartir (pendiente) -> FALLO:', e.message.split('\n')[0].slice(0, 160));
  }

  console.log('--- esperando a que llegue la sinopsis ---');
  await page.waitForTimeout(8000);
  await inspeccionar('YA CARGADA comprar ', comprarSel);
  try {
    await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (d) d.close(); });
    await page.click(compartirSel, { timeout: 3000 });
    await page.waitForTimeout(300);
    const abierto = await page.evaluate(() => !!document.querySelector('dialog[open]'));
    console.log('CLIC compartir (cargada) -> dialog abierto:', abierto);
  } catch (e) {
    console.log('CLIC compartir (cargada) -> FALLO:', e.message.split('\n')[0].slice(0, 160));
  }

  if (errores.length) console.log('ERRORES:', errores.slice(0, 6));
  await b.close();
})();
