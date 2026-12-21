-- Borra las cuentas que deja la batería de Playwright y lo que colgaba de
-- ellas. Se ejecuta a mano:
--
--   npx supabase db query --remote --yes -f scripts/limpiar-datos-de-prueba.sql
--
-- NO es una migración: no describe el esquema, sino una limpieza puntual de
-- datos. En supabase/migrations/ se ejecutaría en cualquier entorno nuevo, y
-- ahí no hay nada que limpiar.
--
-- POR QUÉ HACE FALTA: la batería corre contra Supabase Cloud, no contra una
-- base local (no hay Docker), así que cada ejecución deja unos cientos de
-- cuentas de prueba en producción.
--
-- ================== CÓMO DECIDE A QUIÉN BORRA ==================
--
-- Por `profiles.is_test`, la marca que la propia batería pone a cada cuenta
-- nada más crearla (20261231050000 y pw-smoke/marcar-de-prueba.js).
--
-- ANTES SE DECIDÍA POR LA FORMA DEL NOMBRE, y se cambió el 20-12-2026 porque
-- es frágil por los dos lados: basta que un script nuevo nombre a sus cuentas
-- de otra manera para que una de prueba sobreviva, y basta que una persona
-- elija un nombre con esa forma para que se la lleve por delante. Para una
-- operación irreversible no vale.
--
-- Y antes de eso se conservaba una lista de nombres y se borraba todo lo
-- demás, que era aún peor por dos motivos, los dos vistos ese mismo día:
--
--   1. La lista envejece. Aquel fichero conservaba solo `loloortega`, así que
--      lanzarlo tal cual habría borrado a TODA la beta.
--   2. Aunque la lista esté al día, no lo está durante el rato que se tarda
--      en revisarla: mientras se preparaba la limpieza se registró alguien
--      (`jifcrespo`, con Google) y habría caído dentro.
--
-- EL NOMBRE NO SE TIRA: PASA A SER UN CHIVATO. Abajo hay dos avisos que
-- comparan las dos señales, de modo que se vigilan la una a la otra en vez de
-- sustituirse. Ninguno aborta; se leen en el ensayo.
--
-- Y LA LISTA SE CONGELA ANTES DE BORRAR: el conjunto se calcula una vez en
-- una tabla temporal y el `delete` va contra ella, así que quien se registre
-- mientras corre no puede verse afectado.
--
-- Qué NO se toca: el catálogo (`data_source = 'catalog'`), los géneros de
-- seed.sql, y cualquier cuenta que no esté marcada.
--
-- Qué se borra: esas cuentas —en cascada se van perfil, libros, lecturas,
-- contactos, bloqueos, reportes, comentarios, reacciones, notificaciones,
-- conversaciones y mensajes— y las obras que dieron de alta a mano, pero solo
-- si quedan huérfanas: sin dueño, sin verificar y sin que nadie las tenga.
--
-- Va en una transacción: o se hace todo o no se hace nada.
--
-- ANTES DE EJECUTARLO DE VERDAD, cambia el `commit` final por `rollback` y
-- mira los números. Y si quieres revisar la lista nombre a nombre antes de
-- borrar, vuelca `_borrar` a un fichero en una pasada aparte.

begin;

-- 1. El conjunto, congelado. A partir de aquí nada se recalcula.
create temporary table _borrar on commit drop as
  select u.id, p.username
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.is_test
      -- Una cuenta de auth sin perfil no la pudo marcar nadie, porque la
      -- marca vive en profiles. Es basura por definición.
      or p.username is null;

-- 2. Guardas. Más vale fallar que borrar de más.
do $$
declare n_borrar int; n_queda int;
begin
  select count(*) into n_borrar from _borrar;
  select count(*) into n_queda from auth.users where id not in (select id from _borrar);

  if n_queda = 0 then
    raise exception 'No quedaría ninguna cuenta: abortado sin borrar nada';
  end if;

  raise notice 'Se borran % cuentas; quedan %.', n_borrar, n_queda;
end $$;

-- 2b. Los dos chivatos. El nombre ya no decide nada, pero sigue sabiendo
-- algo, así que se cruzan las dos señales. Ninguno aborta: avisan.
--
-- VAN A UNA TABLA TEMPORAL Y SALEN EN EL `select` FINAL, no por `raise
-- notice`: `supabase db query` solo devuelve la última fila de la última
-- sentencia (CLAUDE.md §3), así que un `notice` aquí no lo lee nadie y el
-- chivato sería decorativo. Es el mismo motivo por el que la suite pgTAP
-- necesita `resumir.sed`.
create temporary table _avisos (texto text) on commit drop;

-- Marcadas con un nombre que NO parece de script: o un script cambió su
-- forma de nombrar, o el marcador pilló a alguien por error. Mirar SIEMPRE
-- esta lista antes de cambiar el rollback por commit.
insert into _avisos
select 'OJO marcadas con nombre que no parece de script: ' || string_agg(username, ', ')
  from _borrar
 where username is not null
   and username !~ '^[a-z][a-z0-9]{1,9}(_[a-z])?_[a-z0-9]{5,6}$'
   and username !~ '^user_[a-z0-9]{10}$'
having count(*) > 0;

-- Y al revés: nombre de script pero SIN marcar. Son cuentas de prueba que
-- se escaparon (creadas antes de este cambio, o con el marcador caído).
insert into _avisos
select 'OJO parecen de prueba y no están marcadas: ' || string_agg(username, ', ')
  from public.profiles p
 where not p.is_test
   and (p.username ~ '^[a-z][a-z0-9]{1,9}(_[a-z])?_[a-z0-9]{5,6}$'
        or p.username ~ '^user_[a-z0-9]{10}$')
having count(*) > 0;

-- 3. Las cuentas.
delete from auth.users u where u.id in (select id from _borrar);

-- 4. Obras manuales huérfanas. `created_by` ya es null (la FK es
--    `on delete set null`), así que el filtro es ese más que nadie las tenga.
create temporary table _obras_a_borrar on commit drop as
  select w.id
    from public.works w
   where w.data_source = 'user'
     and w.verified = false
     and w.created_by is null
     and not exists (select 1 from public.user_books ub where ub.work_id = w.id)
     and not exists (select 1 from public.list_items li where li.work_id = w.id)
     and not exists (select 1 from public.works otra where otra.merged_into = w.id);

-- editions y external_identifiers no van en cascada: hay que quitarlos antes.
delete from public.external_identifiers ei
 where ei.entity_type = 'edition'
   and ei.entity_id in (select id from public.editions
                         where work_id in (select id from _obras_a_borrar));
delete from public.external_identifiers ei
 where ei.entity_type = 'work'
   and ei.entity_id in (select id from _obras_a_borrar);
delete from public.editions where work_id in (select id from _obras_a_borrar);
-- work_contributors y work_genres sí van en cascada.
delete from public.works    where id      in (select id from _obras_a_borrar);

-- 5. Autores que se quedan sin ninguna obra.
delete from public.external_identifiers ei
 where ei.entity_type = 'person'
   and ei.entity_id in (select p.id from public.persons p
                         where not exists (select 1 from public.work_contributors wc
                                            where wc.person_id = p.id));
delete from public.persons p
 where not exists (select 1 from public.work_contributors wc where wc.person_id = p.id);

select 'cuentas=' || (select count(*) from auth.users)::text
   || ' obras='    || (select count(*) from public.works)::text
   || ' personas=' || (select count(*) from public.persons)::text
   || ' | quedan: ' || (select coalesce(string_agg(username, ', ' order by created_at), '-')
                          from public.profiles)
   || ' | marcadas_que_quedan=' || (select count(*) from public.profiles where is_test)::text
   || ' | avisos: ' || (select coalesce(string_agg(texto, ' // '), 'ninguno') from _avisos)
  as resultado;

commit;
