// Comprueba la lista blanca de redirecciones SIN mandar ni un correo:
// /auth/v1/verify valida el redirect_to ANTES que el token, asi que su
// Location dice si la URL esta permitida (va a ella) o no (cae a site_url).
const fs = require('fs');
const { request } = require('playwright');
const env = fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8');
const val = (k) => (env.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1]?.trim();
const URL_SB = val('NEXT_PUBLIC_SUPABASE_URL');
const KEY = val('NEXT_PUBLIC_SUPABASE_ANON_KEY') || val('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
(async () => {
  const api = await request.newContext({ extraHTTPHeaders: { apikey: KEY } });
  for (const destino of [
    'https://libbook.app/auth/callback',
    'https://www.libbook.app/auth/callback',
    'http://localhost:3000/auth/callback',
  ]) {
    const r = await api.get(
      `${URL_SB}/auth/v1/verify?token=noexiste&type=recovery&redirect_to=${encodeURIComponent(destino)}`,
      { maxRedirects: 0 }
    );
    const loc = r.headers()['location'] || '(sin location)';
    const base = loc.split('#')[0].split('?')[0];
    console.log(base === destino ? 'PERMITIDA  ' : 'RECHAZADA  ', destino, '->', base);
  }
  await api.dispose();
  process.exit(0);
})();
