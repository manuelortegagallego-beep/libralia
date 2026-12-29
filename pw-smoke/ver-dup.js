const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const ID = '91e541ec';
(async () => {
  const { data: ws } = await a.from('works').select('*').eq('original_title','Jasón'); const w = ws[0];
  console.log('--- works ---'); console.log(JSON.stringify(w, null, 1));
  for (const [t, col] of [['editions','work_id'],['work_contributors','work_id'],['work_genres','work_id'],['external_identifiers','entity_id'],['user_books','work_id']]) {
    const { data, error } = await a.from(t).select('*').eq(col, w.id);
    console.log('---', t, '---', error ? error.message : JSON.stringify(data));
  }
  // Lecturas colgando de ese user_book
  const { data: ubs } = await a.from('user_books').select('id, user_id').eq('work_id', w.id);
  for (const ub of ubs||[]) {
    const { data: rs } = await a.from('reading_sessions').select('id, outcome, rating, review, personal_note, created_at').eq('user_book_id', ub.id);
    const { data: p } = await a.from('profiles').select('username').eq('id', ub.user_id).single();
    console.log('lecturas de', p?.username, '->', JSON.stringify(rs));
  }
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
