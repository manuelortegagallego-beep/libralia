const { request } = require('playwright');
const BASE = 'http://localhost:3000';
(async () => {
  const api = await request.newContext();
  const casos = [
    ['sin parametros',            `${BASE}/auth/confirm`],
    ['tipo invalido',             `${BASE}/auth/confirm?token_hash=abc&type=cualquiera`],
    ['sin token',                 `${BASE}/auth/confirm?type=recovery`],
    ['token falso (recovery)',    `${BASE}/auth/confirm?token_hash=noexiste123&type=recovery`],
    ['token falso (signup)',      `${BASE}/auth/confirm?token_hash=noexiste123&type=signup`],
  ];
  let mal = 0;
  for (const [nombre, url] of casos) {
    const r = await api.get(url, { maxRedirects: 0 });
    const loc = r.headers()['location'] || '(ninguno)';
    const ok = loc.includes('/login?error=enlace');
    if (!ok) mal++;
    console.log(ok ? 'OK  ' : 'MAL ', nombre.padEnd(24), r.status(), '->', loc);
  }
  // Y que el mensaje de ese error se ve de verdad en la pantalla.
  const r = await api.get(`${BASE}/login?error=enlace`);
  const html = await r.text();
  const sale = html.includes('Ese enlace ya no vale');
  console.log(sale ? 'OK   mensaje en /login visible' : 'MAL  no se ve el mensaje en /login');
  if (!sale) mal++;
  console.log(mal === 0 ? '\nTODO VERDE' : `\n${mal} FALLOS`);
  await api.dispose();
  process.exit(mal === 0 ? 0 : 1);
})();
