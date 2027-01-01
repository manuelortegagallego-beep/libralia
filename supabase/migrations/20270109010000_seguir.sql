-- ---------------------------------------------------------------------------
-- Libbook abierto: de contactos mutuos a seguir (31-12-2026)
-- ---------------------------------------------------------------------------
--
-- POR QUÉ. Libbook nació cerrado: todo vínculo era mutuo y aprobado, y la
-- interfaz solo ofrecía Privado y Contactos (§4.6). Medido el 29-12-2026 (§8):
-- de 20 cuentas reales, 10 no han escrito nunca nada, y casi todas SÍ tienen
-- un contacto aceptado. Entrar y conectar funciona; descubrir, no. Y como
-- nadie tiene contenido visible para un desconocido, no se puede enseñar nada
-- de nadie: ni reseñas de otros lectores en la ficha, ni un feed público.
--
-- LA IDEA ENTERA CABE EN EL TRAMO DEL MEDIO DE UNA FUNCIÓN. Toda la
-- autorización pasa por `private.can_view(owner, vis)` (§4.1, §4.2). Hoy su
-- nivel 'contacts' pregunta `private.are_contacts(a, b)`, que es SIMÉTRICA.
-- Pasa a preguntar `private.me_sigue(owner, viewer)`: ¿el que mira sigue al
-- dueño, con el seguimiento aceptado? DIRECCIONAL.
--
-- Por eso NINGUNA POLÍTICA RLS CAMBIA DE FORMA: todas llaman a `can_view`. Lo
-- que cambia es qué contesta.
--
-- EL ENUM NO SE RENOMBRA. 'contacts' se queda como está en la base y pasa a
-- leerse «Seguidores» en la interfaz (`src/lib/visibilidad.ts`). Renombrar un
-- valor de enum obliga a tocar 46 migraciones, 177 casos pgTAP y cada
-- comparación de la app, para no ganar nada que el usuario vea.
--
--   public   -> Público     : cualquiera, con sesión o sin ella
--   contacts -> Seguidores  : quien te sigue y tú has aceptado
--   private  -> Privado     : solo tú
--
-- EL ORDEN DE ESTE FICHERO IMPORTA y está elegido:
--   1. la tabla, con sus políticas
--   2. el traspaso de `contacts`, ANTES de que exista el trigger de estado
--   3. los triggers
--   4. las funciones y vistas que cambian de pregunta
--   5. las notificaciones
--   6. las dos funciones acotadas nuevas
--   7. la apertura retroactiva, en su propio bloque y la última

-- ---------------------------------------------------------------------------
-- 1. public.follows
-- ---------------------------------------------------------------------------

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  -- Se reusa el enum que ya existe: los dos estados son los mismos.
  status      public.contact_status not null default 'pending',
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint follows_no_uno_mismo check (follower_id <> followee_id)
);

-- La PK ya indexa por seguidor; hace falta el otro lado para contar seguidores
-- y para la lista de quién te sigue.
create index follows_followee_idx on public.follows (followee_id, status);

alter table public.follows enable row level security;

-- Ves TUS filas: a quién sigues y quién te sigue. Lo de un tercero (sus
-- contadores, su lista si es público) va por funciones acotadas, abajo, no
-- aflojando esto.
create policy follows_select on public.follows for select to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- Seguir es un acto propio, y no se puede con un bloqueo de por medio. El
-- `status` NO se mira aquí: lo pone el trigger, que es lo que impide
-- auto-aceptarse en un perfil privado.
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid())
              and not private.is_blocked_between(follower_id, followee_id));

-- Aceptar es cosa del seguido, y solo de 'pending' a 'accepted'.
create policy follows_update on public.follows for update to authenticated
  using (followee_id = (select auth.uid()) and status = 'pending')
  with check (followee_id = (select auth.uid()) and status = 'accepted');

-- Cualquiera de los dos borra: dejar de seguir, y también QUITARSE UN
-- SEGUIDOR, que con el modelo de contactos no existía.
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

revoke all on public.follows from anon;
grant select, insert, update, delete on public.follows to authenticated;
grant select, insert, update, delete on public.follows to service_role;

-- ---------------------------------------------------------------------------
-- 2. Traspaso de `contacts`, y por qué es NEUTRO EN PERMISOS
-- ---------------------------------------------------------------------------
--
-- Hoy A ve el contenido 'contacts' de B si y solo si son contactos aceptados.
-- Después, A lo ve si A sigue a B con el seguimiento aceptado. Convertir cada
-- contacto aceptado en DOS seguimientos deja a todo el mundo viendo
-- exactamente lo mismo que veía. Lo que amplía es el bloque 7, que va aparte
-- a propósito.
--
-- VA ANTES DE CREAR EL TRIGGER DE ESTADO, que si no reescribiría el `status`
-- de cada fila según el perfil del seguido y convertiría las solicitudes
-- pendientes en seguimientos aceptados.
insert into public.follows (follower_id, followee_id, status, created_at)
select c.requester_id, c.addressee_id, 'accepted', c.created_at
  from public.contacts c where c.status = 'accepted'
on conflict do nothing;

insert into public.follows (follower_id, followee_id, status, created_at)
select c.addressee_id, c.requester_id, 'accepted', c.created_at
  from public.contacts c where c.status = 'accepted'
on conflict do nothing;

insert into public.follows (follower_id, followee_id, status, created_at)
select c.requester_id, c.addressee_id, 'pending', c.created_at
  from public.contacts c where c.status = 'pending'
on conflict do nothing;

-- `contacts` SE QUEDA, vacía de uso. Es lo mismo que se hizo con `lists`
-- (§12): borrarla es irreversible y no hace daño donde está. A partir de aquí
-- no la lee ni la escribe nadie; su trigger de notificación se retira abajo.

-- ---------------------------------------------------------------------------
-- 3. Los dos triggers
-- ---------------------------------------------------------------------------

-- QUIÉN DECIDE SI UN SEGUIMIENTO NACE ACEPTADO: la base, no la app. Perfil
-- público -> 'accepted' al momento; privado -> 'pending'. Va aquí por lo mismo
-- que §4.5 y §4.18: hay varios caminos de escritura —el botón «Seguir», el
-- enlace de invitación /i/{usuario}, y el que venga después— y acordarse en
-- cada uno es acordarse de olvidarse en el siguiente. Y además es lo que
-- impide que nadie se auto-acepte en un perfil privado escribiendo el estado
-- desde la API.
create function private.follows_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_vis public.visibility_level;
begin
  select profile_visibility into v_vis
    from public.profiles where id = new.followee_id;
  new.status := case when v_vis = 'public' then 'accepted'::public.contact_status
                     else 'pending'::public.contact_status end;
  return new;
end;
$$;

create trigger follows_before_insert before insert on public.follows
  for each row execute function private.follows_status();

-- Y al abrir el perfil, los pendientes se aceptan solos: quedarían colgando de
-- una puerta que ya no existe, porque cualquiera puede seguirte sin pedir
-- permiso desde ese momento.
create function private.follows_al_abrir_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.follows set status = 'accepted'
   where followee_id = new.id and status = 'pending';
  return null;
end;
$$;

create trigger profiles_abrir_acepta_pendientes
  after update of profile_visibility on public.profiles
  for each row
  when (old.profile_visibility is distinct from new.profile_visibility
        and new.profile_visibility = 'public')
  execute function private.follows_al_abrir_perfil();

-- ---------------------------------------------------------------------------
-- 4. Las preguntas que cambian
-- ---------------------------------------------------------------------------

-- ¿El que mira sigue al dueño? DIRECCIONAL, que es todo el cambio.
create function private.me_sigue(owner uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select viewer is not null and exists (
    select 1 from public.follows f
    where f.follower_id = viewer and f.followee_id = owner and f.status = 'accepted'
  );
$$;

-- En los dos sentidos. La usan los mensajes directos y nada más: §4.20 sigue
-- sin tener moderación ni forma de reportar un mensaje, así que abrir la
-- bandeja a desconocidos sería el camino corto para molestar a alguien. Con
-- esto, abrir tu perfil NO abre tu bandeja.
create function private.nos_seguimos(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.me_sigue(a, b) and private.me_sigue(b, a);
$$;

grant execute on function private.me_sigue(uuid, uuid)     to anon, authenticated;
grant execute on function private.nos_seguimos(uuid, uuid) to anon, authenticated;

-- LA FUNCIÓN CENTRAL. El orden no se toca: dueño > bloqueo (en los dos
-- sentidos) > público > seguidores > nada. Lo único que cambia es la pregunta
-- del cuarto escalón.
create or replace function private.can_view(owner uuid, vis public.visibility_level)
returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is not null and owner = (select auth.uid()) then true
    when (select auth.uid()) is not null
         and private.is_blocked_between(owner, (select auth.uid())) then false
    when vis = 'public' then true
    when vis = 'contacts' then private.me_sigue(owner, (select auth.uid()))
    else false
  end;
$$;

-- Se conserva el NOMBRE (lo nombra la política `profiles_select`) y cambia lo
-- que mira: ¿hay un seguimiento, en cualquier estado, entre el que mira y
-- `other`? Es lo que deja poner nombre a quien te ha pedido seguirte.
create or replace function private.has_contact_request(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.follows f
    where (f.follower_id = (select auth.uid()) and f.followee_id = other)
       or (f.followee_id = (select auth.uid()) and f.follower_id = other)
  ) and not private.is_blocked_between(other, (select auth.uid()));
$$;

-- Las vistas del feed: mismas columnas, misma condición, una pregunta nueva.
-- Siguen siendo `security_invoker`, así que las filas pasan antes por la RLS
-- de `user_books`/`reading_sessions`, que es `can_view` (§4.8).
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
  and private.me_sigue(ub.user_id, (select auth.uid()));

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
  and private.me_sigue(rs.user_id, (select auth.uid()));

-- Y las dos gemelas de «Descubrir»: lo PÚBLICO y reciente de quien no sigues.
-- Mismas tres condiciones del feed, cambiando «me sigue» por «es público», y
-- quitando de en medio lo que ya sale en la otra pestaña.
create view public.descubrir_altas with (security_invoker = true) as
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
  and ub.visibility = 'public'
  and ub.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
  and not private.me_sigue(ub.user_id, (select auth.uid()));

create view public.descubrir_lecturas with (security_invoker = true) as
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
  and rs.visibility = 'public'
  and rs.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
  and not private.me_sigue(rs.user_id, (select auth.uid()));

grant select on public.descubrir_altas, public.descubrir_lecturas to authenticated;

-- Reaccionar y comentar: la base vuelve a comprobar que el evento está de
-- verdad en tu feed (§4.13, §4.16). Ahora «tu feed» son dos pestañas, así que
-- la condición gana la rama pública. Es el único sitio de esta migración donde
-- se amplía quién puede ESCRIBIR, y por eso lleva sus casos pgTAP.
create or replace function private.feed_alta_visible(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_books ub
    join public.profiles p on p.id = ub.user_id
    where ub.id = p_event_id
      and p.share_activity
      and ub.shared_to_feed
      and ub.user_id <> (select auth.uid())
      and (private.me_sigue(ub.user_id, (select auth.uid()))
           or ub.visibility = 'public')
      -- `can_view` sigue delante de todo: es lo que corta con un bloqueo.
      and private.can_view(ub.user_id, ub.visibility)
  );
$$;

create or replace function private.feed_lectura_visible(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.reading_sessions rs
    join public.profiles p on p.id = rs.user_id
    where rs.id = p_event_id
      and p.share_activity
      and rs.shared_to_feed
      and rs.user_id <> (select auth.uid())
      and (private.me_sigue(rs.user_id, (select auth.uid()))
           or rs.visibility = 'public')
      and private.can_view(rs.user_id, rs.visibility)
  );
$$;

-- Mensajes directos (§4.20). `conversacion_mia` NO cambia —el historial se
-- sigue leyendo aunque dejéis de seguiros— y solo cambia la de escribir, que
-- es justo esa diferencia la que lo consigue.
create or replace function private.puedo_escribir_conversacion(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_id
      and (select auth.uid()) in (c.user_a, c.user_b)
      and not private.is_blocked_between(c.user_a, c.user_b)
      and private.nos_seguimos(c.user_a, c.user_b)
  );
$$;

-- El directorio (§4.23). Mismo freno y mismos límites; lo único que cambia es
-- `vinculo`, que pasa de simétrico a direccional para poder pintar el botón
-- correcto sin una consulta por fila.
create or replace function public.buscar_personas(p_texto text, p_pagina int default 0)
returns table (
  id           uuid,
  username     text,
  display_name text,
  bio          text,
  avatar_url   text,
  vinculo      text
)
language sql stable security definer set search_path = '' as $$
  with yo as (select (select auth.uid()) as uid),
  texto as (select private.sin_acentos(trim(coalesce(p_texto, ''))) as t)
  select
    p.id,
    p.username,
    p.display_name,
    p.bio,
    p.avatar_url,
    case
      when yo_le_sigo.status = 'accepted' and me_sigue.status = 'accepted' then 'mutuo'
      when yo_le_sigo.status = 'accepted' then 'sigo'
      when yo_le_sigo.status = 'pending'  then 'pendiente'
      when me_sigue.status   = 'accepted' then 'me_sigue'
      else 'ninguno'
    end as vinculo
  from public.profiles p
  left join public.follows yo_le_sigo
    on yo_le_sigo.follower_id = (select uid from yo) and yo_le_sigo.followee_id = p.id
  left join public.follows me_sigue
    on me_sigue.follower_id = p.id and me_sigue.followee_id = (select uid from yo)
  where (select uid from yo) is not null
    and p.id <> (select uid from yo)
    and p.discoverable
    and not private.is_blocked_between(p.id, (select uid from yo))
    and (select length(t) from texto) >= 3
    and (
      p.username like '%' || (select t from texto) || '%'
      or private.sin_acentos(p.display_name) like '%' || (select t from texto) || '%'
    )
  order by
    (p.username = (select t from texto)) desc,
    (p.username like (select t from texto) || '%') desc,
    p.username,
    p.id
  limit 20
  offset least(greatest(coalesce(p_pagina, 0), 0), 2) * 20;
$$;

-- ---------------------------------------------------------------------------
-- 5. Notificaciones
-- ---------------------------------------------------------------------------
--
-- El trigger se muda de `contacts` a `follows`, y gana el caso nuevo: en un
-- perfil público seguir no es pedir permiso, así que lo que le llega al
-- seguido es «X te sigue» y no una solicitud que atender.
create function private.tg_notificar_seguimiento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'accepted' then
    perform private.notificar(new.followee_id, new.follower_id, 'seguidor');
  elsif tg_op = 'INSERT' and new.status = 'pending' then
    perform private.notificar(new.followee_id, new.follower_id, 'contact_request');
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status <> 'accepted' then
    perform private.notificar(new.follower_id, new.followee_id, 'contact_accepted');
  end if;
  return null;
end;
$$;

create trigger notificar_seguimiento
  after insert or update on public.follows
  for each row execute function private.tg_notificar_seguimiento();

-- `contacts` deja de avisar de nada: ya no la escribe nadie, y si alguien la
-- tocara desde SQL el aviso hablaría de un vínculo que la app no mira.
drop trigger if exists notificar_contacto on public.contacts;

-- ---------------------------------------------------------------------------
-- 6. Las dos funciones acotadas nuevas
-- ---------------------------------------------------------------------------
--
-- `follows_select` solo deja ver TUS filas, y un perfil público tiene que
-- poder decir «148 seguidores». Son el noveno y el décimo caso del patrón de
-- §4.13, §4.16, §4.17, §4.19 y las dos de §12: `security definer`, escritas y
-- probadas en la base, nunca una excepción en el frontend.

-- Solo dos enteros por persona. Ni un nombre, ni un id de quien sigue.
create function public.contadores_de_perfil(p_ids uuid[])
returns table (id uuid, seguidores integer, siguiendo integer)
language sql stable security definer set search_path = '' as $$
  select
    p.id,
    (select count(*)::integer from public.follows f
      where f.followee_id = p.id and f.status = 'accepted'),
    (select count(*)::integer from public.follows f
      where f.follower_id = p.id and f.status = 'accepted')
  from public.profiles p
  where p.id = any(p_ids)
    and (select auth.uid()) is not null
    and not private.is_blocked_between(p.id, (select auth.uid()));
$$;

-- La lista, y SOLO de un perfil público o del tuyo. De un perfil privado la
-- lista de seguidores es suya: es el mismo criterio que su biblioteca.
-- Devuelve lo mismo que `tarjetas_de_perfil` (§4.17) y nada más.
create function public.lista_seguimientos(
  p_user   uuid,
  p_tipo   text,              -- 'seguidores' | 'siguiendo'
  p_pagina int default 0
)
returns table (
  id           uuid,
  username     text,
  display_name text,
  bio          text,
  avatar_url   text
)
language sql stable security definer set search_path = '' as $$
  select q.id, q.username, q.display_name, q.bio, q.avatar_url
  from public.profiles duenio
  join public.follows f
    on (p_tipo = 'seguidores' and f.followee_id = duenio.id)
    or (p_tipo = 'siguiendo'  and f.follower_id = duenio.id)
  join public.profiles q
    on q.id = case when p_tipo = 'seguidores' then f.follower_id else f.followee_id end
  where duenio.id = p_user
    and (select auth.uid()) is not null
    and f.status = 'accepted'
    -- Público, o tuyo.
    and (duenio.profile_visibility = 'public' or duenio.id = (select auth.uid()))
    -- Un bloqueo tapa en los dos sentidos, como en todas las demás.
    and not private.is_blocked_between(duenio.id, (select auth.uid()))
    and not private.is_blocked_between(q.id, (select auth.uid()))
  order by q.username, q.id
  limit 50
  offset least(greatest(coalesce(p_pagina, 0), 0), 9) * 50;
$$;

revoke execute on function public.contadores_de_perfil(uuid[]) from public, anon;
grant  execute on function public.contadores_de_perfil(uuid[]) to authenticated;
revoke execute on function public.lista_seguimientos(uuid, text, int) from public, anon;
grant  execute on function public.lista_seguimientos(uuid, text, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 6 bis. Salir (o no) en los buscadores
-- ---------------------------------------------------------------------------
--
-- Un perfil público pasa a ser accesible SIN CUENTA, así que puede acabar en
-- Google. Eso es lo que se quiere —es la mitad del descubrimiento— pero tiene
-- que poder apagarse, y por separado del directorio: salir en Libbook cuando
-- alguien te busca por el nombre y salir en un buscador de fuera no son la
-- misma decisión.
--
-- `default true` es correcto aquí y no inventa un hecho sobre nadie: es una
-- PREFERENCIA, no el registro de algo ocurrido —al revés que
-- `terms_accepted_at` (§9), que se quedó sin default justo por eso—. Y SIN
-- TRIGGER DE INMUTABILIDAD, el razonamiento de `discoverable` (§4.23): es
-- suya y la cambia cuando quiera, y `profiles_update` solo deja escribir el
-- perfil propio.
--
-- NO DECIDE QUIÉN VE QUÉ (§4.1): un perfil privado no se indexa aunque esto
-- esté a true, porque lo que lo tapa es `can_view`. Esto solo dice si se le
-- pide a un robot que no lo guarde.
alter table public.profiles
  add column indexable boolean not null default true;

-- ---------------------------------------------------------------------------
-- 7. LA APERTURA RETROACTIVA
-- ---------------------------------------------------------------------------
--
-- DECISIÓN DEL TITULAR, 31-12-2026, con el aviso dado: abrir retroactivamente
-- amplía la exposición de las 19 cuentas reales sin que lo hayan pedido, y lo
-- que se vea durante esas horas, visto queda. Se hace porque es lo coherente
-- con el cambio, y queda escrito aquí para que no haya que deducirlo.
--
-- DOS LÍMITES, que no son recortar la decisión sino leerla bien:
--
--   * LO QUE ALGUIEN PUSO EN 'private' A MANO SE QUEDA EN 'private'. «Abrir»
--     es mover lo que está en 'contacts' —el valor por defecto que nadie
--     eligió— a 'public'. Destruir una decisión expresa de privacidad es otra
--     cosa, y no es esta.
--   * QUIEN DIJO «NO, GRACIAS» AL FEED SIGUE SIN APARECER (§4.5). El trigger
--     `user_books_zz_compartir` salta en cada `update of visibility` y
--     recalcularía `shared_to_feed`, revocando esa decisión a su espalda. Se
--     guarda antes y se repone después; reponerlo NO vuelve a disparar el
--     trigger, que solo mira la columna `visibility`.
--
-- EL ORDEN DE LOS UPDATES IMPORTA: `user_books` antes que `reading_sessions`,
-- porque el trigger `reading_sessions_visibility` rechaza una lectura más
-- pública que su libro (§4.3).

create temporary table _sin_compartir_ub on commit drop as
  select id from public.user_books where shared_to_feed = false;
create temporary table _sin_compartir_rs on commit drop as
  select id from public.reading_sessions where shared_to_feed = false;

update public.user_books       set visibility = 'public'          where visibility = 'contacts';
update public.user_books       set wishlist_visibility = 'public' where wishlist_visibility = 'contacts';
update public.reading_sessions set visibility = 'public'          where visibility = 'contacts';

update public.user_books ub set shared_to_feed = false
  from _sin_compartir_ub t where t.id = ub.id and ub.shared_to_feed;
update public.reading_sessions rs set shared_to_feed = false
  from _sin_compartir_rs t where t.id = rs.id and rs.shared_to_feed;

-- El perfil va el ÚLTIMO de los tres: dispara
-- `profiles_abrir_acepta_pendientes`, y eso es lo que se quiere —una solicitud
-- pendiente a un perfil que acaba de abrirse ya no tiene a qué esperar—.
update public.profiles set default_visibility = 'public' where default_visibility = 'contacts';
update public.profiles set profile_visibility = 'public' where profile_visibility = 'contacts';

-- Y los defaults de columna, para lo que nazca a partir de ahora. §4.4 sigue
-- en pie: la visibilidad de lo nuevo sale del perfil, nunca del código de la
-- interfaz; lo que cambia es con qué nace el perfil.
alter table public.profiles alter column profile_visibility set default 'public';
alter table public.profiles alter column default_visibility set default 'public';

comment on table public.follows is
  'Seguimiento unilateral (31-12-2026). Sustituye a `contacts`, que se queda inerte. El estado lo decide un trigger segun el perfil del seguido: publico -> aceptado, privado -> pendiente.';
