const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const UB = '50036f61-a1b6-4ac2-b133-cabb9844dea8';
const W  = '91e541ec-4413-4201-a664-c81ac7b8fa53';
(async () => {
  for (const t of ['reaction_altas','comment_altas']) {
    const { data, error } = await a.from(t).select('*').eq('event_id', UB);
    console.log(t + ':', error ? 'ERROR ' + (error.message||JSON.stringify(error)) : JSON.stringify(data));
  }
  const { data: n, error: en } = await a.from('notifications').select('*').eq('work_id', W);
  console.log('notifications:', en ? 'ERROR ' + en.message : JSON.stringify(n));
  const { data: na, error: ena } = await a.from('notifications').select('*').eq('alta_id', UB);
  console.log('notifications por alta_id:', ena ? 'ERROR ' + ena.message : JSON.stringify(na));
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
