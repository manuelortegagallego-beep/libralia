-- Qué reacción fue, en la propia notificación.
--
-- El aviso decía "Ha reaccionado a «X»" porque la tabla no sabía de qué
-- reacción se trataba: solo guardaba el tipo de notificación. Ahora guarda
-- también el tipo de reacción, para poder decir "A Maripaz también le gusta
-- «X»" en vez de la frase genérica.
--
-- Esto no es copiar contenido (CLAUDE.md §4.9 y §4.15): un valor del enum no
-- es texto de nadie, es la naturaleza del hecho que la notificación ya
-- describe, igual que `kind` distingue un alta de una lectura. El nombre de
-- quien reacciona y el título del libro se siguen leyendo con RLS al pintar,
-- así que un bloqueo posterior sigue dejando la notificación sin poder
-- enseñarse.

alter table public.notifications
  add column reaction_kind public.reaction_kind;

comment on column public.notifications.reaction_kind is
  'Qué reacción la provocó. Solo para kind = reaction_alta | reaction_lectura; null en las demás.';

-- ---------------------------------------------------------------------
-- private.notificar: un parámetro más
--
-- Se borra y se recrea en vez de un `create or replace`: añadir un parámetro
-- con valor por defecto crearía una sobrecarga en lugar de sustituirla, y
-- las llamadas de cuatro argumentos quedarían ambiguas entre las dos.
-- ---------------------------------------------------------------------
drop function if exists private.notificar(uuid, uuid, public.notification_kind, uuid);

create function private.notificar(
  p_user_id  uuid,
  p_actor_id uuid,
  p_kind     public.notification_kind,
  p_work_id  uuid default null,
  p_reaction public.reaction_kind default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Avisarse a uno mismo no tiene sentido, y un bloqueo en cualquier
  -- sentido corta la relación entera (CLAUDE.md §4.7).
  if p_user_id is null or p_actor_id is null or p_user_id = p_actor_id then
    return;
  end if;
  if private.is_blocked_between(p_user_id, p_actor_id) then
    return;
  end if;

  if p_work_id is null then
    insert into public.notifications (user_id, actor_id, kind, reaction_kind)
    values (p_user_id, p_actor_id, p_kind, p_reaction)
    on conflict (user_id, actor_id, kind) where work_id is null
      do update set created_at = now(), read_at = null,
                    reaction_kind = excluded.reaction_kind;
  else
    insert into public.notifications (user_id, actor_id, kind, work_id, reaction_kind)
    values (p_user_id, p_actor_id, p_kind, p_work_id, p_reaction)
    on conflict (user_id, actor_id, kind, work_id) where work_id is not null
      -- Cambiar de reacción es un update (CLAUDE.md §4.13), así que el aviso
      -- tiene que pasar a decir la nueva.
      do update set created_at = now(), read_at = null,
                    reaction_kind = excluded.reaction_kind;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Los dos triggers de reacción pasan ahora el tipo
-- ---------------------------------------------------------------------
create or replace function private.tg_notificar_reaccion_alta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  select ub.user_id, ub.work_id into v_owner, v_work
  from public.user_books ub where ub.id = new.event_id;
  perform private.notificar(v_owner, new.user_id, 'reaction_alta', v_work, new.kind);
  return null;
end;
$$;

create or replace function private.tg_notificar_reaccion_lectura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  select rs.user_id, ub.work_id into v_owner, v_work
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  where rs.id = new.event_id;
  perform private.notificar(v_owner, new.user_id, 'reaction_lectura', v_work, new.kind);
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Quitar la reacción retira el aviso
--
-- Antes daba igual: "Ha reaccionado" no decía nada que pudiera volverse
-- falso. Ahora el aviso afirma algo concreto ("también le gusta"), y dejarlo
-- después de que la persona haya retirado su reacción sería enseñar algo que
-- ya no es cierto.
--
-- Solo se borra si no queda ninguna otra reacción de esa persona sobre ese
-- mismo libro por la misma vía: un libro puede tener varias lecturas
-- (relecturas), y sus avisos se funden en uno solo por el índice único.
-- ---------------------------------------------------------------------
create function private.tg_olvidar_reaccion_alta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  select ub.user_id, ub.work_id into v_owner, v_work
  from public.user_books ub where ub.id = old.event_id;
  if v_owner is null then
    return null;
  end if;
  if exists (
    select 1 from public.reaction_altas ra
    join public.user_books ub on ub.id = ra.event_id
    where ra.user_id = old.user_id and ub.user_id = v_owner and ub.work_id = v_work
  ) then
    return null;
  end if;
  delete from public.notifications
  where user_id = v_owner and actor_id = old.user_id
    and kind = 'reaction_alta' and work_id = v_work;
  return null;
end;
$$;

create trigger olvidar_reaccion_alta
  after delete on public.reaction_altas
  for each row execute function private.tg_olvidar_reaccion_alta();

create function private.tg_olvidar_reaccion_lectura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  select rs.user_id, ub.work_id into v_owner, v_work
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  where rs.id = old.event_id;
  if v_owner is null then
    return null;
  end if;
  if exists (
    select 1 from public.reaction_lecturas rl
    join public.reading_sessions rs on rs.id = rl.event_id
    join public.user_books ub on ub.id = rs.user_book_id
    where rl.user_id = old.user_id and rs.user_id = v_owner and ub.work_id = v_work
  ) then
    return null;
  end if;
  delete from public.notifications
  where user_id = v_owner and actor_id = old.user_id
    and kind = 'reaction_lectura' and work_id = v_work;
  return null;
end;
$$;

create trigger olvidar_reaccion_lectura
  after delete on public.reaction_lecturas
  for each row execute function private.tg_olvidar_reaccion_lectura();
