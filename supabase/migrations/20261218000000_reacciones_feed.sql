-- Reacciones a los eventos del feed (14-12-2026).
--
-- Dos tablas y no una: cada reacción cuelga del evento al que responde, y los
-- eventos viven en tablas distintas (user_books para las altas,
-- reading_sessions para las lecturas). Con la clave ajena puesta, borrar un
-- libro o una lectura se lleva por delante sus reacciones sin código extra.
--
-- Una reacción por persona y evento: la clave primaria es (event_id, user_id),
-- así que cambiar de tipo es un update y quitarla es un delete. No se acumulan.
--
-- PRIVACIDAD (CLAUDE.md §4): quién puede reaccionar NO lo decide la interfaz.
-- Cada política vuelve a comprobar en la base que el evento está de verdad en
-- el feed de quien reacciona: el autor comparte actividad, ha dicho que sí a
-- ese evento concreto, son contactos aceptados, no hay bloqueo y la
-- visibilidad de la fila lo permite (private.can_view). Es la misma condición
-- que las vistas feed_altas / feed_lecturas, escrita una sola vez en
-- private.feed_alta_visible / private.feed_lectura_visible.

create type public.reaction_kind as enum ('like', 'love', 'also_read');

-- ---------------------------------------------------------------------
-- ¿Está este evento en MI feed ahora mismo?
-- security definer porque necesita leer contacts/blocks/profiles por debajo
-- de su RLS, igual que private.are_contacts. Vive en "private": no es
-- llamable desde la API.
-- ---------------------------------------------------------------------
create function private.feed_alta_visible(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_books ub
    join public.profiles p on p.id = ub.user_id
    where ub.id = p_event_id
      and p.share_activity
      and ub.shared_to_feed
      and ub.user_id <> (select auth.uid())
      and private.are_contacts(ub.user_id, (select auth.uid()))
      and private.can_view(ub.user_id, ub.visibility)
  );
$$;

create function private.feed_lectura_visible(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.reading_sessions rs
    join public.profiles p on p.id = rs.user_id
    where rs.id = p_event_id
      and p.share_activity
      and rs.shared_to_feed
      and rs.user_id <> (select auth.uid())
      and private.are_contacts(rs.user_id, (select auth.uid()))
      and private.can_view(rs.user_id, rs.visibility)
  );
$$;

-- ¿Es mío el evento? El autor ve siempre quién ha reaccionado a lo suyo,
-- aunque luego deje de compartirlo.
create function private.alta_propia(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_books ub
    where ub.id = p_event_id and ub.user_id = (select auth.uid())
  );
$$;

create function private.lectura_propia(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reading_sessions rs
    where rs.id = p_event_id and rs.user_id = (select auth.uid())
  );
$$;

grant execute on function private.feed_alta_visible(uuid)    to authenticated;
grant execute on function private.feed_lectura_visible(uuid) to authenticated;
grant execute on function private.alta_propia(uuid)          to authenticated;
grant execute on function private.lectura_propia(uuid)       to authenticated;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table public.reaction_altas (
  event_id   uuid not null references public.user_books (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index reaction_altas_user on public.reaction_altas (user_id);

create table public.reaction_lecturas (
  event_id   uuid not null references public.reading_sessions (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index reaction_lecturas_user on public.reaction_lecturas (user_id);

alter table public.reaction_altas    enable row level security;
alter table public.reaction_lecturas enable row level security;

-- ---------------------------------------------------------------------
-- Políticas
-- Ver: la mía siempre, las de mis propios eventos, y las de un evento que
-- tengo delante en el feed. Escribir: solo la mía, y solo sobre un evento
-- que de verdad está en mi feed (ni el mío propio, que el feed no lo enseña).
-- ---------------------------------------------------------------------
create policy reaction_altas_select on public.reaction_altas for select to authenticated
  using (user_id = (select auth.uid())
         or private.alta_propia(event_id)
         or private.feed_alta_visible(event_id));
create policy reaction_altas_insert on public.reaction_altas for insert to authenticated
  with check (user_id = (select auth.uid()) and private.feed_alta_visible(event_id));
create policy reaction_altas_update on public.reaction_altas for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.feed_alta_visible(event_id));
create policy reaction_altas_delete on public.reaction_altas for delete to authenticated
  using (user_id = (select auth.uid()));

create policy reaction_lecturas_select on public.reaction_lecturas for select to authenticated
  using (user_id = (select auth.uid())
         or private.lectura_propia(event_id)
         or private.feed_lectura_visible(event_id));
create policy reaction_lecturas_insert on public.reaction_lecturas for insert to authenticated
  with check (user_id = (select auth.uid()) and private.feed_lectura_visible(event_id));
create policy reaction_lecturas_update on public.reaction_lecturas for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.feed_lectura_visible(event_id));
create policy reaction_lecturas_delete on public.reaction_lecturas for delete to authenticated
  using (user_id = (select auth.uid()));

-- Defensa en profundidad: anon no toca estas tablas ni para leer.
revoke all on public.reaction_altas, public.reaction_lecturas from anon;
grant select, insert, update, delete on public.reaction_altas    to authenticated;
grant select, insert, update, delete on public.reaction_lecturas to authenticated;

-- ---------------------------------------------------------------------
-- Nombres de quien reacciona
--
-- DECISIÓN EXPRESA (14-12-2026): en el feed se ven los nombres de quien
-- reacciona, no solo el número. Se advirtió del efecto y se aceptó: quien
-- reacciona a un evento se enseña a TODOS los que ven ese evento, que son los
-- contactos del autor, y entre ellos puede haber gente que no sea contacto
-- suya. Reaccionar, aquí, es un acto público dentro del círculo del autor.
--
-- Por eso esta función es security definer: profiles_select solo deja leer el
-- perfil de los contactos propios (profile_visibility nace en 'contacts'), y
-- un join normal devolvería filas sin nombre. Lo que se salta la RLS de
-- profiles es esta regla nueva, escrita y probada en la base, no el frontend:
--   * solo devuelve filas de eventos que quien pregunta puede ver en su feed
--     (o que son suyos),
--   * solo devuelve username y display_name, nada más del perfil,
--   * y nunca enseña a alguien con quien hay un bloqueo en cualquier sentido.
-- ---------------------------------------------------------------------
create function public.reacciones_de_eventos(p_altas uuid[], p_lecturas uuid[])
returns table (
  fuente       text,
  event_id     uuid,
  kind         public.reaction_kind,
  reactor_id   uuid,
  username     text,
  display_name text
)
language sql stable security definer set search_path = '' as $$
  select 'alta'::text, r.event_id, r.kind, r.user_id, p.username, p.display_name
  from public.reaction_altas r
  join public.profiles p on p.id = r.user_id
  where r.event_id = any (coalesce(p_altas, '{}'::uuid[]))
    and (private.feed_alta_visible(r.event_id) or private.alta_propia(r.event_id))
    and not private.is_blocked_between(r.user_id, (select auth.uid()))
  union all
  select 'lectura'::text, r.event_id, r.kind, r.user_id, p.username, p.display_name
  from public.reaction_lecturas r
  join public.profiles p on p.id = r.user_id
  where r.event_id = any (coalesce(p_lecturas, '{}'::uuid[]))
    and (private.feed_lectura_visible(r.event_id) or private.lectura_propia(r.event_id))
    and not private.is_blocked_between(r.user_id, (select auth.uid()));
$$;

revoke execute on function public.reacciones_de_eventos(uuid[], uuid[]) from public, anon;
grant execute on function public.reacciones_de_eventos(uuid[], uuid[]) to authenticated;
