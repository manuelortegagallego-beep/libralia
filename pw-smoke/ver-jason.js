const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
(async () => {
  const { data, error } = await a.from('works')
    .select('id, original_title, title_es, first_year, data_source, verified, created_by, merged_into, created_at, work_contributors(role, persons(name)), editions(isbn13, cover_url)')
    .or('original_title.ilike.%jason%,title_es.ilike.%jason%');
  if (error) throw error;
  for (const w of data) {
    const { count } = await a.from('user_books').select('*', { count: 'exact', head: true }).eq('work_id', w.id);
    const { data: p } = await a.from('profiles').select('username').eq('id', w.created_by).maybeSingle();
    console.log(JSON.stringify({
      id: w.id, titulo: w.original_title, es: w.title_es, anio: w.first_year,
      fuente: w.data_source, verificado: w.verified, creador: p?.username ?? w.created_by,
      alta: w.created_at, fusionado: w.merged_into,
      autores: (w.work_contributors||[]).map(c=>c.persons?.name),
      isbn: (w.editions||[]).map(e=>e.isbn13), portada: (w.editions||[]).some(e=>e.cover_url),
      enBibliotecas: count,
    }, null, 1));
  }
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
