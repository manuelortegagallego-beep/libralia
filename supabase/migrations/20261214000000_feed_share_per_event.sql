-- Compartir al feed por evento: antes "share_activity" era todo-o-nada
-- (si estaba activado, TODA alta y lectura aparecía en el feed de los
-- contactos). Ahora cada alta/lectura necesita además su propio sí
-- explícito del usuario, en una pantalla de confirmación tras guardar.
-- share_activity sigue siendo el interruptor general: si está apagado,
-- no se pregunta nunca y nada se comparte.
alter table public.user_books
  add column shared_to_feed boolean not null default false;
alter table public.reading_sessions
  add column shared_to_feed boolean not null default false;

create or replace view public.feed_altas with (security_invoker = true) as
select
  ub.id as event_id,
  p.id as actor_id,
  p.username as actor_username,
  p.display_name as actor_display_name,
  w.id as work_id,
  coalesce(w.title_es, w.original_title) as titulo,
  ub.reading_status,
  ub.ownership,
  ub.created_at as event_at
from public.user_books ub
join public.profiles p on p.id = ub.user_id
join public.works w on w.id = ub.work_id
where p.share_activity
  and ub.shared_to_feed
  and ub.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
  and private.are_contacts(ub.user_id, (select auth.uid()));

create or replace view public.feed_lecturas with (security_invoker = true) as
select
  rs.id as event_id,
  p.id as actor_id,
  p.username as actor_username,
  p.display_name as actor_display_name,
  w.id as work_id,
  coalesce(w.title_es, w.original_title) as titulo,
  rs.outcome,
  rs.rating,
  rs.review,
  rs.contains_spoilers,
  rs.created_at as event_at
from public.reading_sessions rs
join public.user_books ub on ub.id = rs.user_book_id
join public.works w on w.id = ub.work_id
join public.profiles p on p.id = rs.user_id
where p.share_activity
  and rs.shared_to_feed
  and rs.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
  and private.are_contacts(rs.user_id, (select auth.uid()));
