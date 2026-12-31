-- Descubrimiento de lectores y reporte de comentarios (31-12-2026).
--
-- POR QUÉ. De 20 cuentas reales, 10 no han añadido nunca un libro, y casi
-- todas sí tienen un contacto aceptado: la gente llega invitada por alguien y
-- se queda sola. Hasta hoy, para encontrar a otra persona en Libbook había que
-- saber su nombre de usuario EXACTO.
--
-- ESTO DEROGA UNA DECISIÓN EXPRESA (CLAUDE.md §12: "no hay autocompletado de
-- usuarios, a propósito, para no poder enumerarlos"). Se hace a sabiendas, por
-- decisión del titular del 31-12-2026, con tres frenos y un interruptor para
-- quedarse fuera. La línea de §12 se reescribe, no se silencia.
--
-- NINGUNA POLÍTICA CAMBIA. Lo que hay aquí son: una preferencia nueva en
-- `profiles`, una función `security definer` acotada —el séptimo caso del
-- patrón de §4.13, §4.16, §4.17, §4.19 y §12—, una ampliación de
-- `can_view_avatar` y tres columnas en `reports`.

-- ---------------------------------------------------------------------------
-- 1. La preferencia: salir o no en las búsquedas de personas
-- ---------------------------------------------------------------------------

-- `default true` es correcto aquí, al revés que en `terms_accepted_at` (§9):
-- aquello registraba un HECHO —que alguien aceptó algo— y rellenarlo habría
-- sido falsificarlo. Esto es una PREFERENCIA, y la que se aplica a quien no ha
-- dicho nada es justamente la que el titular ha elegido: se sale por defecto.
alter table public.profiles
  add column discoverable boolean not null default true;

comment on column public.profiles.discoverable is
  'Si aparece en la búsqueda de personas. Lo cambia su dueño desde Mi cuenta.';

-- NO lleva trigger de inmutabilidad, al revés que `alta_redundante` (§4.18),
-- `terms_accepted_at` e `is_test` (§9). Aquellas tres las escribe el sistema y
-- el dueño no debe poder tocarlas; esta es SUYA y la cambia cuando quiera.
-- `profiles_update` ya la deja escribir solo a su dueño.

-- ---------------------------------------------------------------------------
-- 2. Buscar personas por una parte del nombre
-- ---------------------------------------------------------------------------

-- Quitar acentos sin añadir la extensión `unaccent` (§2: avisar antes de
-- añadir una dependencia). `translate` es del núcleo de PostgreSQL y aquí
-- basta: el `username` ya es [a-z0-9_] por su check, así que esto solo importa
-- para el nombre visible — buscar "jose" tiene que encontrar a "José".
create function private.sin_acentos(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(
    lower(coalesce(t, '')),
    'áéíóúüñàèìòùâêîôûäëïöç',
    'aeiouunaeiouaeiouaeioc'
  );
$$;

-- `security definer` por el mismo motivo que `tarjetas_de_perfil` (§4.17):
-- `profiles_select` solo deja leer el perfil de los contactos propios, y aquí
-- hace falta encontrar a quien todavía no lo es. Y acotada igual: devuelve
-- SOLO lo que ya devolvía esa función —username, nombre, bio y la ruta del
-- avatar—, nunca el correo, ni las preferencias de visibilidad, ni nada de su
-- biblioteca.
--
-- NO AMPLÍA QUÉ SE PUEDE VER DE UNA PERSONA CONCRETA: `tarjetas_de_perfil` ya
-- devolvía todo esto por id desde el 15-12-2026. Lo que cambia es que ahora se
-- la puede ENCONTRAR sin saberse su nombre de memoria.
--
-- Devuelve además el vínculo que ya tienes con ella, que es lo que permite
-- pintar el botón correcto sin una consulta por fila (N+1 en la pantalla que
-- más filas tiene).
create function public.buscar_personas(p_texto text, p_pagina int default 0)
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
  -- FRENO 1: mínimo 3 caracteres. Con una o dos letras, `%a%` devuelve media
  -- base de datos, que es justo lo que no se quiere.
  texto as (select private.sin_acentos(trim(coalesce(p_texto, ''))) as t)
  select
    p.id,
    p.username,
    p.display_name,
    p.bio,
    p.avatar_url,
    case
      when c.status = 'accepted' then 'contacto'
      when c.requester_id = (select uid from yo) then 'enviada'
      when c.requester_id is not null then 'recibida'
      else 'ninguno'
    end as vinculo
  from public.profiles p
  left join public.contacts c
    on (c.requester_id = p.id and c.addressee_id = (select uid from yo))
    or (c.addressee_id = p.id and c.requester_id = (select uid from yo))
  where (select uid from yo) is not null
    and p.id <> (select uid from yo)
    -- Quien se ha quitado del directorio no sale. Sigue encontrándose por su
    -- nombre exacto con `find_user_by_username`, que es como se llega desde un
    -- enlace de invitación o de un perfil compartido: esto decide si apareces
    -- al buscar a medias, no si existes.
    and p.discoverable
    and not private.is_blocked_between(p.id, (select uid from yo))
    and (select length(t) from texto) >= 3
    and (
      p.username like '%' || (select t from texto) || '%'
      or private.sin_acentos(p.display_name) like '%' || (select t from texto) || '%'
    )
  -- Orden determinista, que es lo que una prueba necesita para poder afirmar
  -- algo (la lección del desempate del buscador de libros, §5.2): primero la
  -- coincidencia exacta, después la que empieza por lo escrito, y el username
  -- como último desempate.
  order by
    (p.username = (select t from texto)) desc,
    (p.username like (select t from texto) || '%') desc,
    p.username,
    -- FRENO 2: 20 por página y 3 páginas como tope. No es un límite de
    -- frecuencia —eso necesitaría guardar estado, o sea una tabla, o Redis,
    -- que §2 prohíbe—, pero sin poder pasar de la tercera página no se saca el
    -- padrón recorriendo el abecedario.
    p.id
  limit 20
  offset least(greatest(coalesce(p_pagina, 0), 0), 2) * 20;
$$;

revoke execute on function public.buscar_personas(text, int) from public, anon;
grant execute on function public.buscar_personas(text, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. La foto se ve en el directorio
-- ---------------------------------------------------------------------------

-- Hasta hoy, a quien no es contacto tuyo se le enseñaba el monograma (§4.14 y
-- §4.17, "la foto sigue sin verse, decisión expresa"). Una lista de resultados
-- en monogramas no sirve para reconocer a nadie, que es a lo que se va.
--
-- ESTO SÍ CAMBIA LO QUE VE LA GENTE, y va dicho en voz alta. Es coherente con
-- la decisión de salir por defecto: quien no quiera, se quita del directorio
-- con el mismo interruptor y vuelve a estar como estaba.
--
-- NINGUNA POLÍTICA CAMBIA: las cuatro de `storage.objects` son las mismas y
-- siguen llamando a esta función. Lo que cambia es lo que ella responde.
create or replace function private.can_view_avatar(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select
       -- La regla de siempre: dueño > bloqueo > público > contactos.
       private.can_view(p.id, p.profile_visibility)
       -- Y además, desde el 31-12-2026: quien está en el directorio enseña su
       -- cara a quien tenga sesión. El bloqueo sigue mandando por encima, en
       -- los dos sentidos, igual que en `can_view`.
       or (
         p.discoverable
         and (select auth.uid()) is not null
         and not private.is_blocked_between(p.id, (select auth.uid()))
       )
     from public.profiles p where p.id = owner),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. Reportar un comentario
-- ---------------------------------------------------------------------------

-- Hasta hoy solo se podía reportar a una PERSONA. §4.16 dejó los comentarios
-- sin moderación a propósito —el autor borra los suyos y el dueño del evento
-- borra cualquiera del suyo—, y eso se mantiene: esto no añade moderación
-- previa ni revisión sistemática, solo una vía para avisar.
--
-- `target_user_id` sigue siendo obligatorio y es el AUTOR del comentario, así
-- que reportar un comentario es reportar a su autor señalando qué escribió.
-- Por eso no hay que tocar el not null, ni el check que ya había, ni la
-- política `reports_insert`, que solo exige `reporter_id = auth.uid()`.
-- NINGUNA POLÍTICA CAMBIA.
alter table public.reports
  add column comment_alta_id    uuid references public.comment_altas (id) on delete set null,
  add column comment_lectura_id uuid references public.comment_lecturas (id) on delete set null,
  add column comment_text       text check (char_length(comment_text) <= 240);

-- Un comentario cuelga de un alta o de una lectura, nunca de las dos. Es la
-- misma razón por la que hay dos tipos de notificación de comentario (§4.15) y
-- dos columnas de evento (§4.16): cada tabla vive por su cuenta.
alter table public.reports
  add constraint reports_un_solo_comentario
  check (comment_alta_id is null or comment_lectura_id is null);

-- EL TEXTO SE COPIA, y es una excepción consciente a §4.9, que dice que el
-- feed y las notificaciones referencian y nunca copian. Aquí hace falta por
-- dos motivos: un reporte sin lo denunciado no se puede revisar, y el autor
-- puede borrar su comentario justo después —de hecho es lo que hará—, con lo
-- que el `on delete set null` dejaría el reporte apuntando a nada. Es el mismo
-- razonamiento que en los mensajes directos (§4.20), y NO ES PRECEDENTE PARA
-- NADA MÁS.
comment on column public.reports.comment_text is
  'Copia del comentario denunciado. Excepción consciente a la regla de no copiar contenido: sin él, un reporte de algo ya borrado no se puede revisar.';

-- `reports` sigue SIN política de select para el dueño de un comentario ajeno:
-- lo suyo lo ve con `mis_reportes()` (§12) y el resto se revisa en Studio.
