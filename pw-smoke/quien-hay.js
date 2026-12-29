// Solo lectura: quien se ha registrado y cuando. No escribe nada.
const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');

const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

(async () => {
  // auth.users: hasta 1000, que sobra.
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;

  const { data: perfiles, error: e2 } = await admin
    .from('profiles')
    .select('id, username, display_name, is_test, terms_accepted_at, created_at');
  if (e2) throw e2;
  const porId = new Map(perfiles.map((p) => [p.id, p]));

  const filas = data.users.map((u) => {
    const p = porId.get(u.id) || {};
    return {
      alta: u.created_at,
      username: p.username ?? '(sin perfil)',
      email: u.email,
      proveedor: (u.app_metadata?.providers || []).join('+') || u.app_metadata?.provider || '?',
      confirmado: !!u.email_confirmed_at,
      ultimaEntrada: u.last_sign_in_at,
      prueba: p.is_test === true,
    };
  }).sort((a, b) => new Date(a.alta) - new Date(b.alta));

  const reales = filas.filter((f) => !f.prueba);
  const pruebas = filas.filter((f) => f.prueba);

  console.log('TOTAL en auth.users:', filas.length, '| marcadas de prueba:', pruebas.length, '| resto:', reales.length);
  console.log('');
  const fmt = (s) => (s ? new Date(s).toISOString().slice(0, 16).replace('T', ' ') : '  -nunca-      ');
  for (const f of reales) {
    console.log(
      fmt(f.alta),
      '|', (f.username || '').padEnd(22),
      '|', (f.proveedor || '').padEnd(13),
      '|', f.confirmado ? 'conf' : 'SIN ',
      '| ult:', fmt(f.ultimaEntrada),
      '|', f.email
    );
  }
  if (pruebas.length) {
    console.log('\n--- marcadas is_test (' + pruebas.length + ') ---');
    for (const f of pruebas) console.log(fmt(f.alta), '|', f.username, '|', f.email);
  }

  // Cuantas se han contado como libros/lecturas, para ver si alguien hizo algo.
  const { count: nLibros } = await admin.from('user_books').select('*', { count: 'exact', head: true });
  const { count: nLecturas } = await admin.from('reading_sessions').select('*', { count: 'exact', head: true });
  console.log('\nuser_books:', nLibros, '| reading_sessions:', nLecturas);
})().catch((e) => { console.error('FALLO:', e.message); process.exit(1); });
