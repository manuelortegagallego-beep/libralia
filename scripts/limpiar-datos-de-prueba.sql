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
-- Por la FORMA DEL NOMBRE, que es un criterio positivo, y NO por descarte.
-- La versión anterior de este fichero hacía lo contrario —conservaba una
-- lista de nombres y borraba todo lo demás— y eso es peligroso por dos
-- motivos, los dos vistos el 20-12-2026:
--
--   1. La lista envejece. Aquel fichero conservaba solo `loloortega`, así que
--      lanzarlo tal cual habría borrado a TODA la beta.
--   2. Aunque la lista esté al día, no lo está durante el rato que se tarda
--      en revisarla: mientras se preparaba la limpieza se registró alguien
--      (`jifcrespo`, con Google) y habría caído dentro.
--
-- Entra solo quien se llama `<prefijo>_[<letra>_]<5-6 alfanuméricos>`
-- (fot_31k3t, tam_a_83d5h, alice18_4i8lz9, priv_5d9ua), más el
-- `user_<10 caracteres>` que `private.handle_new_user` pone a quien entra con
-- Google y todavía no ha elegido nombre. Un nombre de persona no tiene esa
-- forma. Si algún día un script usa otra forma, lo que hay que cambiar es el
-- script, no esto.
--
-- Y LA LISTA SE CONGELA ANTES DE BORRAR: el conjunto se calcula una vez en
-- una tabla temporal y el `delete` va contra ella, así que quien se registre
-- mientras corre no puede verse afectado.
--
-- Qué NO se toca: el catálogo (`data_source = 'catalog'`), los géneros de
-- seed.sql, y cualquier cuenta cuyo nombre no encaje en el patrón.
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
   where p.username is null
      or p.username ~ '^[a-z][a-z0-9]{1,9}(_[a-z])?_[a-z0-9]{5,6}$'
      or p.username ~ '^user_[a-z0-9]{10}$';

-- 2. Guardas. Más vale fallar que borrar de más.
do $$
declare n_borrar int; n_queda int;
begin
  select count(*) into n_borrar from _borrar;
  select count(*) into n_queda from auth.users where id not in (select id from _borrar);

  if n_queda = 0 then
    raise exception 'No quedaría ninguna cuenta: abortado sin borrar nada';
  end if;

  -- Ninguna de las que se van puede tener un nombre fuera del patrón. Es
  -- redundante con el `where` de arriba, y a propósito: si alguien relaja ese
  -- `where`, esto salta.
  if exists (
    select 1 from _borrar
     where username is not null
       and username !~ '^[a-z][a-z0-9]{1,9}(_[a-z])?_[a-z0-9]{5,6}$'
       and username !~ '^user_[a-z0-9]{10}$'
  ) then
    raise exception 'Hay cuentas fuera del patrón en la lista: abortado sin borrar nada';
  end if;

  raise notice 'Se borran % cuentas; quedan %.', n_borrar, n_queda;
end $$;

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
  as resultado;

commit;
