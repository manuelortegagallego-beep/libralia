-- Notificaciones (14-12-2026).
--
-- Hasta ahora cuatro cosas pasaban sin que nadie se enterara: te llega una
-- solicitud de contacto, te la aceptan, alguien reacciona a algo tuyo, y
-- alguien se apunta un libro que ha visto en tu actividad.
--
-- PRIVACIDAD (CLAUDE.md §4):
--  * Como el feed, una notificación NO copia contenido (§4.9): guarda a quién
--    avisa, quién lo provocó, de qué tipo es y sobre qué obra. El texto se
--    compone al pintarla leyendo con RLS, así que si luego hay un bloqueo o
--    el otro deja de compartir, no se puede enseñar lo que ya no se ve.
--  * Nadie puede escribir una notificación desde la API: la tabla NO tiene
--    política de insert. Solo la crean los triggers y la función de abajo,
--    que son security definer. Así nadie puede inundar a nadie.
--  * Solo ves las tuyas. Ni siquiera el que las provoca ve las que ha
--    provocado.

create type public.notification_kind as enum (
  'contact_request',
  'contact_accepted',
  'reaction_alta',
  'reaction_lectura',
  'apuntado'
);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  actor_id   uuid not null references public.profiles (id) on delete cascade,
  kind       public.notification_kind not null,
  -- La obra de la que se habla, cuando la hay. Sin referencia al evento
  -- concreto: una lectura o un alta se borran, y una notificación huérfana
  -- apuntando a nada no serviría para nada. Con la obra y el actor basta
  -- para componer la frase.
  work_id    uuid references public.works (id) on delete cascade,
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_no_a_uno_mismo check (user_id <> actor_id)
);

create index notifications_user on public.notifications (user_id, created_at desc);
create index notifications_sin_leer on public.notifications (user_id) where read_at is null;

-- Una sola notificación por persona, tipo y obra: si alguien quita y vuelve a
-- poner su reacción, se actualiza la que ya había en vez de apilar tres.
-- Dos índices porque en Postgres dos NULL no chocan entre sí.
create unique index notifications_unica_con_obra
  on public.notifications (user_id, actor_id, kind, work_id)
  where work_id is not null;
create unique index notifications_unica_sin_obra
  on public.notifications (user_id, actor_id, kind)
  where work_id is null;

alter table public.notifications enable row level security;

-- Solo las tuyas, y solo para leerlas y marcarlas leídas.
-- Sin política de insert a propósito: ver la cabecera.
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notifications from anon;
grant select, update, delete on public.notifications to authenticated;

-- ---------------------------------------------------------------------
-- Alta de notificaciones: una sola puerta, para no repetir el on conflict.
-- ---------------------------------------------------------------------
create function private.notificar(
  p_user_id  uuid,
  p_actor_id uuid,
  p_kind     public.notification_kind,
  p_work_id  uuid default null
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
    insert into public.notifications (user_id, actor_id, kind)
    values (p_user_id, p_actor_id, p_kind)
    on conflict (user_id, actor_id, kind) where work_id is null
      do update set created_at = now(), read_at = null;
  else
    insert into public.notifications (user_id, actor_id, kind, work_id)
    values (p_user_id, p_actor_id, p_kind, p_work_id)
    on conflict (user_id, actor_id, kind, work_id) where work_id is not null
      do update set created_at = now(), read_at = null;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Triggers: la notificación nace con el hecho que la provoca.
-- Si dependiera de que el código de la app se acuerde de insertarla, antes o
-- después se olvidaría en algún camino (y una escritura hecha desde SQL no
-- avisaría a nadie).
-- ---------------------------------------------------------------------
create function private.tg_notificar_contacto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    -- Le ha llegado una solicitud a quien la recibe.
    perform private.notificar(new.addressee_id, new.requester_id, 'contact_request');
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status <> 'accepted' then
    -- Se la han aceptado a quien la mandó.
    perform private.notificar(new.requester_id, new.addressee_id, 'contact_accepted');
  end if;
  return null;
end;
$$;

create trigger notificar_contacto
  after insert or update on public.contacts
  for each row execute function private.tg_notificar_contacto();

create function private.tg_notificar_reaccion_alta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  select ub.user_id, ub.work_id into v_owner, v_work
  from public.user_books ub where ub.id = new.event_id;
  perform private.notificar(v_owner, new.user_id, 'reaction_alta', v_work);
  return null;
end;
$$;

create trigger notificar_reaccion_alta
  after insert or update on public.reaction_altas
  for each row execute function private.tg_notificar_reaccion_alta();

create function private.tg_notificar_reaccion_lectura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  select rs.user_id, ub.work_id into v_owner, v_work
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  where rs.id = new.event_id;
  perform private.notificar(v_owner, new.user_id, 'reaction_lectura', v_work);
  return null;
end;
$$;

create trigger notificar_reaccion_lectura
  after insert or update on public.reaction_lecturas
  for each row execute function private.tg_notificar_reaccion_lectura();

-- ---------------------------------------------------------------------
-- "Se ha apuntado tu libro"
--
-- Este no puede ser un trigger sobre user_books: cuando alguien añade un
-- libro, la fila no dice de dónde ha salido la idea. Quien lo sabe es la
-- pantalla, que tenía delante el evento del feed. Así que lo pide la app,
-- pero la autorización sigue estando aquí: se comprueba que ese evento
-- estaba de verdad en el feed de quien llama, con la misma función que usan
-- las reacciones. Si no, no avisa a nadie y no dice por qué.
-- ---------------------------------------------------------------------
create function public.avisar_apuntado(p_fuente text, p_event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid;
begin
  if p_fuente = 'alta' then
    if not private.feed_alta_visible(p_event_id) then return; end if;
    select ub.user_id, ub.work_id into v_owner, v_work
    from public.user_books ub where ub.id = p_event_id;
  elsif p_fuente = 'lectura' then
    if not private.feed_lectura_visible(p_event_id) then return; end if;
    select rs.user_id, ub.work_id into v_owner, v_work
    from public.reading_sessions rs
    join public.user_books ub on ub.id = rs.user_book_id
    where rs.id = p_event_id;
  else
    return;
  end if;

  perform private.notificar(v_owner, (select auth.uid()), 'apuntado', v_work);
end;
$$;

revoke execute on function public.avisar_apuntado(text, uuid) from public, anon;
grant execute on function public.avisar_apuntado(text, uuid) to authenticated;
