const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
(async () => {
  const { data: p } = await a.from('profiles').select('id').eq('username','loloortega').single();
  const { data, error } = await a.from('user_books')
    .select('id, created_at, reading_status, works(id, original_title, title_es, first_year, data_source, verified, created_at, work_contributors(role, persons(name)), editions(isbn13))')
    .eq('user_id', p.id).order('created_at', { ascending: false }).limit(14);
  if (error) throw error;
  for (const ub of data) {
    const w = ub.works;
    const aut = (w.work_contributors||[]).filter(c=>c.role==='author').map(c=>c.persons?.name).join(', ');
    console.log(
      ub.created_at.slice(0,16).replace('T',' '), '|',
      (w.original_title||'').slice(0,46).padEnd(46), '|',
      (aut||'-').slice(0,22).padEnd(22), '|',
      (w.data_source||'').padEnd(7), '|',
      (w.editions||[]).map(e=>e.isbn13).filter(Boolean).join(',') || '-sin isbn-', '|',
      w.id.slice(0,8));
  }
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
