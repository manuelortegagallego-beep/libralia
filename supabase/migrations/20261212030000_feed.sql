-- Feed de contactos: dos vistas "security_invoker" (tal y como pedían las
-- notas del propio esquema) para que apliquen las políticas RLS de
-- user_books/reading_sessions de quien consulta, no las del dueño de la
-- vista. La vista NUNCA copia contenido: lee directamente de las tablas.
--
-- Además de lo que ya filtra RLS (visibilidad, bloqueos), el feed añade su
-- propio alcance: solo actividad de mis contactos aceptados que han activado
-- "compartir actividad" (profiles.share_activity), nunca la mía propia.
create view public.feed_altas with (security_invoker = true) as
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
  and ub.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
  and private.are_contacts(ub.user_id, (select auth.uid()));

create view public.feed_lecturas with (security_invoker = true) as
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
  and rs.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
  and private.are_contacts(rs.user_id, (select auth.uid()));

revoke all on public.feed_altas, public.feed_lecturas from anon, authenticated;
grant select on public.feed_altas, public.feed_lecturas to authenticated;
