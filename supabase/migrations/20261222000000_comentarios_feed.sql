-- Comentarios en los eventos de Actividad (15-12-2026).
--
-- Mismo patrón que las reacciones (20261218000000): dos tablas, una por tipo
-- de evento, colgadas del evento con on delete cascade. Borrar el libro o la
-- lectura se lleva sus comentarios sin código extra, y borrar la cuenta se
-- lleva los que escribió esa persona (RGPD, CLAUDE.md §9).
--
-- Diferencia con las reacciones: aquí sí puede haber VARIOS por persona y
-- evento, así que la clave es un id propio y no (event_id, author_id).
--
-- PRIVACIDAD (CLAUDE.md §4). Decisiones del 15-12-2026, expresas:
--  * QUIÉN LEE: quien ve el evento ve TODOS sus comentarios, aunque quien los
--    escribió no sea contacto suyo. Es la misma regla que ya rige los nombres
--    de quien reacciona (§4.13): comentar es un acto público dentro del
--    círculo del autor del evento. Por eso comentarios_de_eventos es
--    security definer y devuelve solo username y display_name del autor.
--  * QUIÉN ESCRIBE: solo sobre un evento que de verdad está en tu feed, y lo
--    vuelve a comprobar la base con private.feed_alta_visible /
--    feed_lectura_visible. No basta con que la interfaz enseñe la caja.
--    El dueño del evento también puede comentar el suyo, para responder.
--  * SIN MODERACIÓN (decisión expresa): no hay reportes de comentarios. El
--    autor borra los suyos y el dueño del evento borra cualquiera del suyo,
--    que es su muro. Para lo demás están el bloqueo y la vida real.
--  * SIN EDITAR: no hay política de update. Un comentario se borra y se
--    vuelve a escribir; así lo que leyó otro no cambia a su espalda.
--  * Un bloqueo en cualquier sentido lo corta todo, como siempre.

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table public.comment_altas (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.user_books (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null,
  -- "Contiene spoiler": la tarjeta lo pinta plegado, igual que una reseña.
  spoiler    boolean not null default false,
  created_at timestamptz not null default now(),
  -- 240 caracteres, y en la base: la validación del formulario no vale como
  -- autorización (CLAUDE.md §10). btrim para que no cuelen 240 espacios.
  constraint comment_altas_body_len check (char_length(btrim(body)) between 1 and 240)
);
create index comment_altas_evento on public.comment_altas (event_id, created_at);
create index comment_altas_autor  on public.comment_altas (author_id);

create table public.comment_lecturas (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.reading_sessions (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null,
  spoiler    boolean not null default false,
  created_at timestamptz not null default now(),
  constraint comment_lecturas_body_len check (char_length(btrim(body)) between 1 and 240)
);
create index comment_lecturas_evento on public.comment_lecturas (event_id, created_at);
create index comment_lecturas_autor  on public.comment_lecturas (author_id);

alter table public.comment_altas    enable row level security;
alter table public.comment_lecturas enable row level security;

-- ---------------------------------------------------------------------
-- Políticas
-- ---------------------------------------------------------------------
create policy comment_altas_select on public.comment_altas for select to authenticated
  using (author_id = (select auth.uid())
         or private.alta_propia(event_id)
         or private.feed_alta_visible(event_id));
create policy comment_altas_insert on public.comment_altas for insert to authenticated
  with check (author_id = (select auth.uid())
              and (private.feed_alta_visible(event_id) or private.alta_propia(event_id)));
-- El autor borra lo suyo; el dueño del evento, cualquiera del suyo.
create policy comment_altas_delete on public.comment_altas for delete to authenticated
  using (author_id = (select auth.uid()) or private.alta_propia(event_id));

create policy comment_lecturas_select on public.comment_lecturas for select to authenticated
  using (author_id = (select auth.uid())
         or private.lectura_propia(event_id)
         or private.feed_lectura_visible(event_id));
create policy comment_lecturas_insert on public.comment_lecturas for insert to authenticated
  with check (author_id = (select auth.uid())
              and (private.feed_lectura_visible(event_id) or private.lectura_propia(event_id)));
create policy comment_lecturas_delete on public.comment_lecturas for delete to authenticated
  using (author_id = (select auth.uid()) or private.lectura_propia(event_id));

revoke all on public.comment_altas, public.comment_lecturas from anon;
grant select, insert, delete on public.comment_altas    to authenticated;
grant select, insert, delete on public.comment_lecturas to authenticated;

-- ---------------------------------------------------------------------
-- Leerlos en lote, con el nombre de quien los escribió
--
-- security definer por lo mismo que reacciones_de_eventos: profiles_select
-- solo deja leer el perfil de los contactos propios, y aquí se enseña a gente
-- que puede no serlo. La excepción está acotada igual que allí:
--   * solo eventos que quien pregunta ve en su feed (o que son suyos),
--   * solo username y display_name, nada más del perfil,
--   * nunca a alguien con quien hay un bloqueo.
-- ---------------------------------------------------------------------
create function public.comentarios_de_eventos(p_altas uuid[], p_lecturas uuid[])
returns table (
  fuente       text,
  event_id     uuid,
  comment_id   uuid,
  body         text,
  spoiler      boolean,
  created_at   timestamptz,
  author_id    uuid,
  username     text,
  display_name text
)
language sql stable security definer set search_path = '' as $$
  select 'alta'::text, c.event_id, c.id, c.body, c.spoiler, c.created_at,
         c.author_id, p.username, p.display_name
  from public.comment_altas c
  join public.profiles p on p.id = c.author_id
  where c.event_id = any (coalesce(p_altas, '{}'::uuid[]))
    and (private.feed_alta_visible(c.event_id) or private.alta_propia(c.event_id))
    and not private.is_blocked_between(c.author_id, (select auth.uid()))
  union all
  select 'lectura'::text, c.event_id, c.id, c.body, c.spoiler, c.created_at,
         c.author_id, p.username, p.display_name
  from public.comment_lecturas c
  join public.profiles p on p.id = c.author_id
  where c.event_id = any (coalesce(p_lecturas, '{}'::uuid[]))
    and (private.feed_lectura_visible(c.event_id) or private.lectura_propia(c.event_id))
    and not private.is_blocked_between(c.author_id, (select auth.uid()));
$$;

revoke execute on function public.comentarios_de_eventos(uuid[], uuid[]) from public, anon;
grant execute on function public.comentarios_de_eventos(uuid[], uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Notificaciones (CLAUDE.md §4.15)
--
-- Dos tipos nuevos, uno por tipo de evento, para que el índice único de
-- notifications no confunda un comentario a tu alta con uno a tu lectura de
-- la misma obra.
--
-- Avisa al dueño del evento y también a quien ya había comentado antes: esto
-- es un hilo, y si respondo a tu comentario tienes que enterarte. Como
-- siempre, la notificación no copia el texto (§4.9): se lee al pintarla.
-- ---------------------------------------------------------------------
alter type public.notification_kind add value 'comment_alta';
alter type public.notification_kind add value 'comment_lectura';

-- Los literales de arriba solo se evalúan cuando el trigger corre, no al
-- crear la función, así que añadirlos y escribirlos aquí no choca con la
-- regla de Postgres de no usar un valor de enum recién añadido en la misma
-- transacción.
create function private.tg_notificar_comentario_alta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid; v_otro uuid;
begin
  select ub.user_id, ub.work_id into v_owner, v_work
  from public.user_books ub where ub.id = new.event_id;

  perform private.notificar(v_owner, new.author_id, 'comment_alta', v_work);

  -- Y a quien ya había comentado ahí, que está en la conversación.
  for v_otro in
    select distinct c.author_id from public.comment_altas c
    where c.event_id = new.event_id
      and c.author_id <> new.author_id
      and c.author_id <> v_owner
  loop
    perform private.notificar(v_otro, new.author_id, 'comment_alta', v_work);
  end loop;

  return null;
end;
$$;

create trigger notificar_comentario_alta
  after insert on public.comment_altas
  for each row execute function private.tg_notificar_comentario_alta();

create function private.tg_notificar_comentario_lectura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid; v_otro uuid;
begin
  select rs.user_id, ub.work_id into v_owner, v_work
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  where rs.id = new.event_id;

  perform private.notificar(v_owner, new.author_id, 'comment_lectura', v_work);

  for v_otro in
    select distinct c.author_id from public.comment_lecturas c
    where c.event_id = new.event_id
      and c.author_id <> new.author_id
      and c.author_id <> v_owner
  loop
    perform private.notificar(v_otro, new.author_id, 'comment_lectura', v_work);
  end loop;

  return null;
end;
$$;

create trigger notificar_comentario_lectura
  after insert on public.comment_lecturas
  for each row execute function private.tg_notificar_comentario_lectura();
