-- Reportes: mínimo viable. Sin notificación por email (decisión del usuario,
-- Resend sigue siendo "más adelante"): se repasan a mano en Supabase Studio,
-- que conecta como superusuario y no pasa por RLS. Por eso no hace falta (ni
-- conviene) una política de SELECT para authenticated: un usuario normal no
-- debe poder listar reportes, ni siquiera los suyos.
create table public.reports (
  id             uuid primary key default gen_random_uuid(),
  reporter_id    uuid not null references public.profiles (id) on delete cascade,
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  reason         text not null check (char_length(reason) between 1 and 1000),
  created_at     timestamptz not null default now(),
  check (reporter_id <> target_user_id)
);
create index reports_target_idx on public.reports (target_user_id);

alter table public.reports enable row level security;

create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

revoke all on public.reports from anon;
grant insert on public.reports to authenticated;
