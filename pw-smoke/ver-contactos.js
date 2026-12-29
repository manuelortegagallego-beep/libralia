const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
(async () => {
  const { data, error } = await a.from('contacts').select('*').limit(5);
  if (error) throw error;
  console.log('columnas:', data[0] ? Object.keys(data[0]).join(', ') : '(tabla vacia)');
  const { count } = await a.from('contacts').select('*', { count: 'exact', head: true });
  console.log('filas en contacts:', count);
  for (const t of ['blocks','reports','notifications','conversations','messages','reaction_altas','comment_altas','push_subscriptions']) {
    const { count: c, error: e } = await a.from(t).select('*', { count: 'exact', head: true });
    console.log(t + ':', e ? 'ERROR ' + e.message : c);
  }
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
