-- 02-01-2027. Dos cosas, las dos de descubrimiento y ninguna de autorización.
--
-- NINGUNA POLÍTICA RLS CAMBIA. La primera mitad es un `limit`; la segunda es
-- el DÉCIMO caso del patrón de §4.13, §4.16, §4.17, §4.19, §4.23 y las dos de
-- §12: `security definer` acotada, escrita y probada en la base, nunca una
-- excepción en el frontend.

-- ---------------------------------------------------------------------------
-- 1. "Libros de la semana" pasa de 5 a 10
-- ---------------------------------------------------------------------------
--
-- Decisión del titular. Cinco portadas en un carrusel se recorren de un
-- gesto y se acaban antes de que la sección llegue a parecer una estantería;
-- con el recuento ya retirado de la tarjeta (02-01-2027), lo único que aporta
-- esa sección es CUÁNTO hay que mirar.
--
-- SE BORRA Y SE RECREA, no se usa `create or replace`. Añadir un parámetro
-- con `default` crea una función NUEVA —otra firma— y deja las dos vivas, así
-- que `libros_de_la_semana()` sin argumentos sería ambigua y PostgreSQL la
-- rechazaría. Es el mismo cuidado que con `private.notificar` el 15-12-2026 y
-- con `comentarios_de_eventos` el 20-12-2026.
drop function if exists public.libros_de_la_semana();

create function public.libros_de_la_semana(p_limite int default 10)
returns table (
  work_id  uuid,
  lecturas integer
)
language sql stable security definer set search_path = '' as $$
  with semana as (
    select
      (date_trunc('week', (now() at time zone 'Europe/Madrid')) - interval '7 days')
        at time zone 'Europe/Madrid' as desde,
      date_trunc('week', (now() at time zone 'Europe/Madrid'))
        at time zone 'Europe/Madrid' as hasta
  )
  select ub.work_id, count(distinct rs.user_id)::integer as lecturas
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  cross join semana s
  where rs.outcome = 'finished'
    and rs.visibility <> 'private'
    and rs.created_at >= s.desde
    and rs.created_at < s.hasta
    -- Hay que haber iniciado sesión, como en las otras funciones acotadas:
    -- esto no se sirve a `anon`.
    and (select auth.uid()) is not null
  group by ub.work_id
  -- `work_id` como segundo criterio para que el orden sea estable entre dos
  -- llamadas con el mismo número de lecturas.
  order by lecturas desc, ub.work_id
  -- El único parámetro es CUÁNTAS filas, y va recortado: sigue sin poderse
  -- preguntar por una obra ni por una persona, que es la defensa de §4.19.
  limit least(greatest(coalesce(p_limite, 10), 1), 50);
$$;

comment on function public.libros_de_la_semana(int) is
  'Las obras que más gente terminó la semana natural anterior (10 por defecto, 50 como tope), con su recuento. security definer acotado: sin identidades en la salida y sin contar lo privado.';

revoke execute on function public.libros_de_la_semana(int) from public, anon;
grant execute on function public.libros_de_la_semana(int) to authenticated;


-- ---------------------------------------------------------------------------
-- 2. A quién seguir: `public.personas_sugeridas`
-- ---------------------------------------------------------------------------
--
-- EL PROBLEMA, medido (§8, 29-12-2026): de 20 cuentas reales, 10 no han
-- escrito nunca nada. Desde el 31-12-2026 hay un directorio, pero HAY QUE
-- SABER A QUIÉN BUSCAR: exige tres letras y un nombre en la cabeza. Quien
-- acaba de llegar no tiene ni una cosa ni la otra, y "Siguiendo" y "Buscar
-- personas" se le quedan en blanco.
--
-- POR QUÉ NO SE PUEDE HACER CON EL CLIENTE DEL USUARIO, que es lo que
-- justifica la excepción: `follows_select` solo deja ver TUS filas y
-- `profiles_select` solo el perfil de quien sigues, así que desde fuera no se
-- puede ni listar candidatos ni contar qué libros tenéis en común. Contar de
-- verdad exige saltarse RLS, y saltársela solo se hace dentro de una función
-- acotada.
--
-- LOS LÍMITES SON LOS MISMOS QUE LOS DEL DIRECTORIO (§4.23), y no es
-- casualidad: esto enseña lo mismo que `buscar_personas` y por las mismas
-- reglas.
--   * Solo con sesión.
--   * Fuera quien se ha quitado del directorio (`discoverable`).
--   * Fuera los bloqueos, en los DOS sentidos (`is_blocked_between`).
--   * Fuera uno mismo y fuera a quien ya sigues o ya has pedido seguir: una
--     sugerencia de alguien que ya sigues no es una sugerencia.
--   * EL ÚNICO PARÁMETRO ES CUÁNTAS FILAS, recortado a 20. No se puede
--     preguntar por una persona concreta ni sondear a nadie.
--   * Devuelve lo MISMO que `buscar_personas` —username, nombre, bio, la
--     RUTA del avatar y el vínculo— y nada más: ni correo, ni
--     `profile_visibility`, ni `default_visibility`, ni `share_activity`, ni
--     nada de su biblioteca.
--
-- EL "EN COMÚN" NO DICE QUÉ LIBRO ES, y eso es deliberado: devuelve un
-- entero. Decir cuáles son filtraría la biblioteca de alguien a quien no
-- sigues, que es justo lo que `can_view` tapa. Y SOLO CUENTA LO QUE NO ES
-- PRIVADO, la misma vara que el feed y que los dos recuentos públicos: quien
-- puso su biblioteca en privado no alimenta el descubrimiento de nadie.
--
-- ALEATORIAS CUANDO NO HAY NADA EN COMÚN, que es el caso de quien acaba de
-- llegar: sin eso la sección saldría vacía justo a quien se hizo para ella.
-- El azar se siembra con el id de quien mira y el día, de modo que la lista
-- no baila a cada recarga pero cambia de un día para otro.
create or replace function public.personas_sugeridas(p_limite int default 10)
returns table (
  id           uuid,
  username     text,
  display_name text,
  bio          text,
  avatar_url   text,
  vinculo      text,
  en_comun     integer
)
language sql stable security definer set search_path = '' as $$
  with yo as (select (select auth.uid()) as uid),
  -- Mis obras que no son privadas. Las privadas no se usan ni para
  -- recomendar: no se filtra nada de ellas, pero tampoco se aprovechan.
  mias as (
    select ub.work_id
    from public.user_books ub
    where ub.user_id = (select uid from yo)
      and ub.visibility <> 'private'
  )
  select
    p.id,
    p.username,
    p.display_name,
    p.bio,
    p.avatar_url,
    -- Siempre 'ninguno' por construcción (abajo se excluye a quien ya
    -- sigues), pero se devuelve igual para que la fila se pinte con el mismo
    -- `BotonSeguir` que el directorio, sin una rama aparte.
    'ninguno'::text as vinculo,
    coalesce(
      (select count(*)
         from public.user_books suyo
         join mias on mias.work_id = suyo.work_id
        where suyo.user_id = p.id
          and suyo.visibility <> 'private'),
      0
    )::integer as en_comun
  from public.profiles p
  where (select uid from yo) is not null
    and p.id <> (select uid from yo)
    and p.discoverable
    and not private.is_blocked_between(p.id, (select uid from yo))
    and not exists (
      select 1 from public.follows f
       where f.follower_id = (select uid from yo)
         and f.followee_id = p.id
    )
  -- Primero quien más comparte contigo; lo demás, al azar pero estable
  -- dentro del día. `md5` en vez de `random()` porque una función `stable`
  -- no puede llamar a `random()` y porque así dos recargas seguidas dan la
  -- misma lista, que es lo que se quiere.
  order by
    en_comun desc,
    md5(p.id::text || (select uid from yo)::text || current_date::text)
  limit least(greatest(coalesce(p_limite, 10), 1), 20);
$$;

comment on function public.personas_sugeridas(int) is
  'A quién seguir: gente del directorio a la que aún no sigues, ordenada por libros en común (sin decir cuáles) y, a igualdad, al azar estable por día. security definer acotada: sin parámetros de identidad, sin bloqueados y sin nada de la biblioteca de nadie.';

revoke execute on function public.personas_sugeridas(int) from public, anon;
grant execute on function public.personas_sugeridas(int) to authenticated;
