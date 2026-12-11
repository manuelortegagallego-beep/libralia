-- =====================================================================
-- Biblioteca de lecturas: esquema inicial (Fase 1)
-- Supabase / PostgreSQL 15+
-- Principios:
--   * Catálogo compartido (works/editions/persons) separado de los datos del usuario.
--   * user_books = pertenencia a la biblioteca; reading_sessions = cada lectura.
--   * La privacidad se decide en UNA función (private.can_view) usada por todas las políticas.
--   * Regla: la visibilidad de una lectura nunca es más pública que la de su libro.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- Schema no expuesto por la API: aquí viven los helpers de privacidad
create schema if not exists private;

-- ---------------------------------------------------------------------
-- 1. Tipos
-- El orden del enum importa: private < contacts < public (se comparan con < y >)
-- ---------------------------------------------------------------------
create type public.visibility_level as enum ('private', 'contacts', 'public');
create type public.reading_status   as enum ('to_read', 'reading', 'read', 'abandoned');
create type public.ownership_status as enum ('not_owned', 'owned', 'borrowed');
create type public.book_format      as enum ('paper', 'ebook', 'audio');
create type public.contact_status   as enum ('pending', 'accepted');
create type public.session_outcome  as enum ('reading', 'finished', 'abandoned');
create type public.contributor_role as enum
  ('author', 'coauthor', 'editor', 'translator', 'illustrator', 'adapter', 'compiler');

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 2. Perfiles y relaciones sociales
-- ---------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  username           text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name       text not null default '' check (char_length(display_name) <= 80),
  bio                text check (char_length(bio) <= 500),
  avatar_url         text,
  profile_visibility public.visibility_level not null default 'contacts',
  default_visibility public.visibility_level not null default 'private',
  share_activity     boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

-- Contactos bidireccionales: solicitud + aceptación
create table public.contacts (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       public.contact_status not null default 'pending',
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- Un solo vínculo por pareja, da igual quién lo pidió
create unique index contacts_pair_uniq
  on public.contacts (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index contacts_addressee_idx on public.contacts (addressee_id);

-- Crea el perfil al registrarse. Si el username de los metadatos no es válido, el registro falla.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    coalesce(nullif(lower(new.raw_user_meta_data ->> 'username'), ''),
             'user_' || substr(replace(new.id::text, '-', ''), 1, 10)),
    coalesce(new.raw_user_meta_data ->> 'display_name', '')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Al bloquear se elimina cualquier vínculo de contacto entre ambos
create function private.blocks_remove_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.contacts
  where (requester_id = new.blocker_id and addressee_id = new.blocked_id)
     or (requester_id = new.blocked_id and addressee_id = new.blocker_id);
  return null;
end $$;
create trigger blocks_after_insert after insert on public.blocks
  for each row execute function private.blocks_remove_contact();

-- La pareja de un contacto no se puede cambiar; solo su estado
create function private.contacts_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
    raise exception 'La pareja de un contacto no se puede modificar';
  end if;
  if new.status = 'accepted' and old.status <> 'accepted' then
    new.responded_at := now();
  end if;
  return new;
end $$;
create trigger contacts_before_update before update on public.contacts
  for each row execute function private.contacts_guard();

-- ---------------------------------------------------------------------
-- 3. Funciones de privacidad (UNA sola fuente de verdad)
-- security definer para leer blocks/contacts sin pasar por su RLS.
-- Viven en schema "private": no son llamables desde la API.
-- ---------------------------------------------------------------------
create function private.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create function private.are_contacts(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.contacts
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

-- ¿Hay una solicitud (en cualquier estado) entre el usuario actual y "other"? Para ver nombre en solicitudes.
create function private.has_contact_request(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.contacts c
    where ((c.requester_id = (select auth.uid()) and c.addressee_id = other)
        or (c.requester_id = other and c.addressee_id = (select auth.uid())))
  ) and not private.is_blocked_between(other, (select auth.uid()));
$$;

-- Regla central: ¿puede el usuario actual ver algo de "owner" con visibilidad "vis"?
-- Orden: dueño > bloqueo (en ambos sentidos) > público > contactos > nada.
create function private.can_view(owner uuid, vis public.visibility_level) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is not null and owner = (select auth.uid()) then true
    when (select auth.uid()) is not null
         and private.is_blocked_between(owner, (select auth.uid())) then false
    when vis = 'public' then true
    when vis = 'contacts' then
      (select auth.uid()) is not null and private.are_contacts(owner, (select auth.uid()))
    else false
  end;
$$;

-- ---------------------------------------------------------------------
-- 4. Catálogo compartido
-- Escritura de usuarios solo para altas manuales (no verificadas).
-- Las altas desde APIs externas, fusiones y verificación: service_role desde el servidor.
-- ---------------------------------------------------------------------
create table public.persons (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 200),
  country    text check (country ~ '^[A-Z]{2}$'),          -- país del autor (ISO 3166-1 alpha-2)
  verified   boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index persons_name_trgm on public.persons using gin (name extensions.gin_trgm_ops);

create table public.works (
  id                uuid primary key default gen_random_uuid(),
  original_title    text not null check (char_length(original_title) between 1 and 500),
  title_es          text check (char_length(title_es) <= 500),
  first_year        smallint check (first_year between -3000 and 2200),
  -- El siglo se deriva del año (NULL para antes de nuestra era o sin año)
  century           smallint generated always as
                      (case when first_year > 0 then ((first_year - 1) / 100 + 1)::smallint end) stored,
  original_language text check (original_language ~ '^[a-z]{2,3}$'),
  merged_into       uuid references public.works (id),     -- fusión de duplicados sin perder bibliotecas
  data_source       text not null default 'user' check (data_source in ('catalog', 'user', 'llm')),
  verified          boolean not null default false,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (merged_into is null or merged_into <> id)
);
create index works_original_title_trgm on public.works using gin (original_title extensions.gin_trgm_ops);
create index works_title_es_trgm       on public.works using gin (title_es extensions.gin_trgm_ops);
create index works_merged_into_idx     on public.works (merged_into) where merged_into is not null;
create trigger works_updated_at before update on public.works
  for each row execute function private.set_updated_at();

create table public.work_contributors (
  work_id   uuid not null references public.works (id) on delete cascade,
  person_id uuid not null references public.persons (id),
  role      public.contributor_role not null default 'author',
  position  smallint not null default 0,
  primary key (work_id, person_id, role)
);
create index work_contributors_person_idx on public.work_contributors (person_id);

create table public.genres (
  id      smallint generated always as identity primary key,
  slug    text not null unique,
  name_es text not null
);

create table public.work_genres (
  work_id  uuid not null references public.works (id) on delete cascade,
  genre_id smallint not null references public.genres (id),
  primary key (work_id, genre_id)
);

create table public.editions (
  id                uuid primary key default gen_random_uuid(),
  work_id           uuid not null references public.works (id),
  isbn13            text unique check (isbn13 ~ '^97[89][0-9]{10}$'),
  publisher         text check (char_length(publisher) <= 200),
  language          text check (language ~ '^[a-z]{2,3}$'),
  translator        text check (char_length(translator) <= 200),
  year              smallint check (year between 1400 and 2200),
  pages             integer check (pages > 0),
  -- Procedencia de la portada: no se descarga en masa, se guarda de dónde viene
  cover_provider    text,
  cover_url         text,
  cover_fetched_at  timestamptz,
  verified          boolean not null default false,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);
create index editions_work_idx on public.editions (work_id);

-- Identificadores externos múltiples (Open Library, Google Books, Wikidata, BNE...)
create table public.external_identifiers (
  id          uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('work', 'edition', 'person')),
  entity_id   uuid not null,
  provider    text not null,
  identifier  text not null,
  created_at  timestamptz not null default now(),
  unique (provider, entity_type, identifier)
);
create index external_identifiers_entity_idx on public.external_identifiers (entity_type, entity_id);

-- ---------------------------------------------------------------------
-- 5. Biblioteca personal y lecturas
-- Wishlist = reading_status 'to_read' + ownership 'not_owned'
-- Pendiente = reading_status 'to_read' + ownership 'owned'
-- ---------------------------------------------------------------------
create table public.user_books (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  work_id        uuid not null references public.works (id),
  reading_status public.reading_status not null default 'to_read',
  ownership      public.ownership_status not null default 'not_owned',
  format         public.book_format,
  visibility     public.visibility_level not null,   -- si llega NULL, un trigger toma el valor por defecto del perfil
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, work_id),
  unique (id, user_id)
);
create index user_books_work_idx on public.user_books (work_id);

create function private.user_books_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.visibility is null then
    select default_visibility into new.visibility from public.profiles where id = new.user_id;
  end if;
  return new;
end $$;
create trigger user_books_before_insert before insert on public.user_books
  for each row execute function private.user_books_defaults();
create trigger user_books_updated_at before update on public.user_books
  for each row execute function private.set_updated_at();

create table public.reading_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_book_id     uuid not null,
  user_id          uuid not null,
  edition_id       uuid references public.editions (id),
  edition_note     text check (char_length(edition_note) <= 200),   -- edición libre, no contamina el catálogo
  started_on       date,
  finished_on      date,
  outcome          public.session_outcome not null default 'reading',
  rating           numeric(2, 1) check ((rating between 0.5 and 5) and (rating * 2 = floor(rating * 2))),  -- medias estrellas
  review           text check (char_length(review) <= 10000),
  contains_spoilers boolean not null default false,
  -- Visibilidad del detalle de la lectura (fechas, valoración, reseña). Nunca > visibilidad del libro.
  visibility       public.visibility_level not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (user_book_id, user_id) references public.user_books (id, user_id) on delete cascade,
  check (started_on is null or finished_on is null or finished_on >= started_on),
  -- Solo se puede valorar o reseñar una lectura terminada
  check ((rating is null and review is null) or outcome = 'finished')
);
create index reading_sessions_user_book_idx on public.reading_sessions (user_book_id);
create index reading_sessions_user_idx      on public.reading_sessions (user_id);

create function private.reading_sessions_check_visibility() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_book public.visibility_level;
begin
  select visibility into v_book from public.user_books where id = new.user_book_id;
  if new.visibility is null then
    new.visibility := v_book;
  end if;
  if new.visibility > v_book then
    raise exception 'La visibilidad de la lectura (%) no puede ser más pública que la del libro (%)',
      new.visibility, v_book using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger reading_sessions_visibility
  before insert or update of visibility, user_book_id on public.reading_sessions
  for each row execute function private.reading_sessions_check_visibility();
create trigger reading_sessions_updated_at before update on public.reading_sessions
  for each row execute function private.set_updated_at();

-- Si el libro pasa a ser menos público, las lecturas se ajustan solas
create function private.clamp_session_visibility() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.reading_sessions
     set visibility = new.visibility
   where user_book_id = new.id and visibility > new.visibility;
  return null;
end $$;
create trigger user_books_clamp_sessions after update of visibility on public.user_books
  for each row when (old.visibility is distinct from new.visibility)
  execute function private.clamp_session_visibility();

-- El estado de la biblioteca sigue a la lectura más reciente (una sola dirección de sincronización)
create function private.sync_book_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.created_at < (select max(created_at) from public.reading_sessions
                       where user_book_id = new.user_book_id) then
    return null;  -- se ha editado una lectura antigua: no tocar el estado actual
  end if;
  update public.user_books
     set reading_status = case new.outcome
           when 'reading'   then 'reading'::public.reading_status
           when 'finished'  then 'read'::public.reading_status
           when 'abandoned' then 'abandoned'::public.reading_status
         end
   where id = new.user_book_id;
  return null;
end $$;
create trigger reading_sessions_sync_status after insert or update of outcome on public.reading_sessions
  for each row execute function private.sync_book_status();

-- ---------------------------------------------------------------------
-- 6. RPCs (en public: llamables desde la app)
-- ---------------------------------------------------------------------

-- Búsqueda de obras por similitud (pg_trgm). El agrupado por obra evita 40 filas de ediciones.
create function public.search_works(q text, lim integer default 10)
returns table (id uuid, original_title text, title_es text, first_year smallint, score real)
language sql stable set search_path = public, extensions as $$
  select w.id, w.original_title, w.title_es, w.first_year,
         greatest(similarity(w.original_title, q), similarity(coalesce(w.title_es, ''), q)) as score
  from public.works w
  where w.merged_into is null
    and (w.original_title % q or w.title_es % q)
  order by score desc
  limit least(coalesce(lim, 10), 50);
$$;

-- Búsqueda exacta por username (para enviar solicitudes). Sin autocompletado: evita enumerar usuarios.
create function public.find_user_by_username(p_username text)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url
  from public.profiles p
  where p.username = lower(p_username)
    and (select auth.uid()) is not null
    and p.id <> (select auth.uid())
    and not private.is_blocked_between(p.id, (select auth.uid()));
$$;

-- Botón "Leído": crea/actualiza la pertenencia y registra la lectura en un solo paso.
-- security invoker (por defecto): se aplican las políticas RLS del usuario.
create function public.mark_as_read(
  p_work_id     uuid,
  p_edition_id  uuid default null,
  p_finished_on date default current_date,
  p_rating      numeric default null,
  p_review      text default null,
  p_visibility  public.visibility_level default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_uid        uuid := (select auth.uid());
  v_book_id    uuid;
  v_book_vis   public.visibility_level;
  v_session_id uuid;
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;

  insert into public.user_books (user_id, work_id, reading_status)
  values (v_uid, p_work_id, 'read')
  on conflict (user_id, work_id)
    do update set reading_status = 'read', updated_at = now()
  returning id, visibility into v_book_id, v_book_vis;

  insert into public.reading_sessions
    (user_book_id, user_id, edition_id, finished_on, outcome, rating, review, visibility)
  values
    (v_book_id, v_uid, p_edition_id, p_finished_on, 'finished', p_rating, p_review,
     coalesce(p_visibility, v_book_vis))
  returning id into v_session_id;

  return v_session_id;
end $$;

-- ---------------------------------------------------------------------
-- 7. Row Level Security
-- Todo se resuelve en la base de datos: el frontend nunca decide quién ve qué.
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.blocks              enable row level security;
alter table public.contacts            enable row level security;
alter table public.persons             enable row level security;
alter table public.works               enable row level security;
alter table public.work_contributors   enable row level security;
alter table public.genres              enable row level security;
alter table public.work_genres         enable row level security;
alter table public.editions            enable row level security;
alter table public.external_identifiers enable row level security;
alter table public.user_books          enable row level security;
alter table public.reading_sessions    enable row level security;

-- profiles (no hay política de INSERT/DELETE: el alta es por trigger y el borrado por cascada desde auth.users)
create policy profiles_select on public.profiles for select to anon, authenticated
  using (id = (select auth.uid())
         or private.can_view(id, profile_visibility)
         or private.has_contact_request(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- blocks: nadie más ve a quién has bloqueado
create policy blocks_select on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy blocks_insert on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));
create policy blocks_delete on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- contacts
create policy contacts_select on public.contacts for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));
create policy contacts_insert on public.contacts for insert to authenticated
  with check (requester_id = (select auth.uid())
              and status = 'pending'
              and not private.is_blocked_between(requester_id, addressee_id));
create policy contacts_update on public.contacts for update to authenticated
  using (addressee_id = (select auth.uid()) and status = 'pending')
  with check (addressee_id = (select auth.uid()) and status = 'accepted');
create policy contacts_delete on public.contacts for delete to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

-- catálogo: lectura para todos
create policy persons_select  on public.persons           for select to anon, authenticated using (true);
create policy works_select    on public.works             for select to anon, authenticated using (true);
create policy contrib_select  on public.work_contributors for select to anon, authenticated using (true);
create policy genres_select   on public.genres            for select to anon, authenticated using (true);
create policy wgenres_select  on public.work_genres       for select to anon, authenticated using (true);
create policy editions_select on public.editions          for select to anon, authenticated using (true);
create policy extids_select   on public.external_identifiers for select to anon, authenticated using (true);

-- catálogo: altas manuales de usuarios (siempre no verificadas). Sin UPDATE/DELETE: eso es service_role.
create policy persons_insert on public.persons for insert to authenticated
  with check (created_by = (select auth.uid()) and verified = false);
create policy works_insert on public.works for insert to authenticated
  with check (created_by = (select auth.uid()) and verified = false
              and merged_into is null and data_source = 'user');
create policy editions_insert on public.editions for insert to authenticated
  with check (created_by = (select auth.uid()) and verified = false);
create policy contrib_insert on public.work_contributors for insert to authenticated
  with check (exists (select 1 from public.works w
                      where w.id = work_contributors.work_id
                        and w.created_by = (select auth.uid()) and not w.verified));
create policy wgenres_insert on public.work_genres for insert to authenticated
  with check (exists (select 1 from public.works w
                      where w.id = work_genres.work_id
                        and w.created_by = (select auth.uid()) and not w.verified));

-- user_books: se ve según visibilidad; solo el dueño escribe
create policy user_books_select on public.user_books for select to anon, authenticated
  using (private.can_view(user_id, visibility));
create policy user_books_insert on public.user_books for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy user_books_update on public.user_books for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy user_books_delete on public.user_books for delete to authenticated
  using (user_id = (select auth.uid()));

-- reading_sessions: el detalle (fechas, valoración, reseña) usa SU visibilidad (<= la del libro)
create policy sessions_select on public.reading_sessions for select to anon, authenticated
  using (private.can_view(user_id, visibility));
create policy sessions_insert on public.reading_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy sessions_update on public.reading_sessions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy sessions_delete on public.reading_sessions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 8. Permisos
-- Defensa en profundidad: aunque RLS falle, anon no escribe y no ve tablas sociales privadas.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on public.profiles, public.user_books, public.reading_sessions,
                public.persons, public.works, public.work_contributors, public.genres,
                public.work_genres, public.editions, public.external_identifiers to anon;

-- El schema "private" no está expuesto por la API; solo hace falta que las políticas puedan llamar a estas funciones
grant usage on schema private to anon, authenticated;
grant execute on function private.can_view(uuid, public.visibility_level)  to anon, authenticated;
grant execute on function private.is_blocked_between(uuid, uuid)           to anon, authenticated;
grant execute on function private.are_contacts(uuid, uuid)                 to anon, authenticated;
grant execute on function private.has_contact_request(uuid)                to anon, authenticated;

revoke execute on function public.find_user_by_username(text) from public, anon;
revoke execute on function public.mark_as_read(uuid, uuid, date, numeric, text, public.visibility_level)
  from public, anon;
grant execute on function public.find_user_by_username(text) to authenticated;
grant execute on function public.mark_as_read(uuid, uuid, date, numeric, text, public.visibility_level)
  to authenticated;
grant execute on function public.search_works(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- NOTAS PARA LAS SIGUIENTES FASES
--  * Vistas, estadísticas, feed y buscadores sobre user_books/reading_sessions:
--    crearlas con "security_invoker = true" para que apliquen estas mismas políticas.
--  * El feed debe REFERENCIAR lecturas y consultarlas con RLS, nunca copiar contenido.
--  * Contadores públicos ("libros leídos") calculados con RLS aplicada, no con totales globales.
--  * Borrado de cuenta (RGPD): borrar el usuario en auth.users elimina perfil, libros y lecturas en cascada.
-- ---------------------------------------------------------------------
