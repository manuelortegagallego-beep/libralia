// Lee QUE ensena Google en su pantalla de acceso cuando se pulsa
// "Continuar con Google" en Libbook. No inicia sesion: solo carga la
// pagina publica de Google y lee el texto de "para continuar en ...".
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const url = 'https://xqouqubkbhgdypylqbyf.supabase.co/auth/v1/authorize'
    + '?provider=google&redirect_to=' + encodeURIComponent('https://libbook.app/auth/callback');
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  console.log('URL final:', p.url().slice(0, 90) + '...');
  const texto = await p.locator('body').innerText();
  for (const linea of texto.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 14)) {
    console.log('  |', linea);
  }
  await b.close();
})().catch(e => { console.error('fallo:', e.message); process.exit(1); });
