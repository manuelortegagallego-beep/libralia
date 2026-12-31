// Dispara UN alta de verdad para ver si el correo de confirmacion llega.
// Usa la clave anonima y la misma llamada que hace la app (auth-actions.ts),
// con el emailRedirectTo apuntando a produccion para que el enlace no acabe
// en localhost.
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const { readFileSync } = require('fs');

const env = Object.fromEntries(
  readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
);

const email = 'manuel.ortega.gallego+alta1@gmail.com';
const username = 'prueba_alta1';
const password = 'ClaveSegura123';

(async () => {
  const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const { data, error } = await anon.auth.signUp({
    email,
    password,
    options: {
      data: { username, display_name: username },
      emailRedirectTo: 'https://libbook.app/auth/callback',
    },
  });

  if (error) {
    console.log('ERROR:', error.code || '(sin codigo)', '|', error.message);
    process.exit(1);
  }

  console.log('usuario creado :', data.user ? data.user.id : '(ninguno)');
  console.log('identities     :', data.user ? data.user.identities.length : '-');
  console.log('sesion abierta :', data.session ? 'SI' : 'NO');
  console.log('confirmado el  :', data.user ? (data.user.email_confirmed_at || '(sin confirmar)') : '-');

  if (data.user && data.user.identities.length === 0) {
    console.log('\n>> Ya existia una cuenta con ese email: NO se ha mandado correo de alta.');
    process.exit(0);
  }
  if (data.session) {
    console.log('\n>> Habia sesion: la confirmacion NO esta activada y NO se manda correo.');
    process.exit(0);
  }

  // Marcar como cuenta de prueba, para que la limpieza se la lleve.
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: e2 } = await admin.from('profiles').update({ is_test: true }).eq('id', data.user.id);
  console.log('marcada de prueba:', e2 ? `FALLO (${e2.message})` : 'si');
  console.log('\n>> Correo de confirmacion enviado a', email);
})();
