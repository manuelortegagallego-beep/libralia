const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const { readFileSync } = require('fs');
const env = Object.fromEntries(
  readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8')
    .split(/\r?\n/).map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ID = '775c6be3-49ee-4ac6-8d98-adf9bea72c36';
const EMAIL_ESPERADO = 'manuel.ortega.gallego+alta1@gmail.com';

(async () => {
  const { data, error } = await db.auth.admin.getUserById(ID);
  if (error) { console.log('No se encuentra:', error.message); process.exit(1); }

  const { data: perfil } = await db.from('profiles').select('username, is_test').eq('id', ID).single();
  console.log('email   :', data.user.email);
  console.log('username:', perfil ? perfil.username : '(sin perfil)');
  console.log('is_test :', perfil ? perfil.is_test : '-');

  // GUARDA: solo se borra si el email es EXACTAMENTE el del alias de prueba.
  if (data.user.email !== EMAIL_ESPERADO) {
    console.log('\nABORTADO: el email no es el de la cuenta de prueba. No se borra nada.');
    process.exit(1);
  }

  const { error: e2 } = await db.auth.admin.deleteUser(ID);
  if (e2) { console.log('Fallo al borrar:', e2.message); process.exit(1); }

  const { error: e3 } = await db.auth.admin.getUserById(ID);
  console.log('\nBorrada:', e3 ? 'si, ya no existe' : 'NO, sigue ahi');
})();
