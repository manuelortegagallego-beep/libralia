const { chromium } = require('playwright');
const ID = '23d32c0d-34ff-4a98-a19c-0aa01b62a944'; // Jason, con ISBN y portada
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 402, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto('http://localhost:3000/libros/' + ID, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3500);

  const barra = await p.locator('nav a:has-text("Biblioteca")').count();
  const compartir = await p.getByRole('button', { name: /Compartir libro/i }).count();
  const comprar = await p.locator('a[href*="amazon.es"]').count();
  const crear = await p.getByRole('link', { name: 'Crear cuenta' }).count();
  const nota = await p.locator('text=/enlaces de compra son de afiliación/i').count();
  console.log('SIN SESION -> barra inferior:', barra, '| compartir:', compartir,
              '| amazon:', comprar, '| crear cuenta:', crear, '| nota afiliado:', nota);
  if (comprar) console.log('  href amazon:', await p.locator('a[href*="amazon.es"]').first().getAttribute('href'));
  await p.screenshot({ path: 'f1-sin-sesion.png', fullPage: true });

  // El modal de compartir
  await p.getByRole('button', { name: /Compartir libro/i }).click();
  await p.waitForTimeout(600);
  console.log('  modal: whatsapp', await p.locator('a[href*="wa.me"]').count(),
              '| copiar', await p.getByRole('button', { name: /Copiar enlace/i }).count(),
              '| enviar a contacto', await p.locator('text=Enviar a un contacto').count());
  await p.screenshot({ path: 'f2-modal-compartir.png' });
  await b.close();
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
