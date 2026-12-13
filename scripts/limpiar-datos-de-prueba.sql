-- Borra las cuentas de prueba que dejaron los smokes de Playwright y lo que
-- colgaba de ellas. Se ejecuta a mano:
--
--   npx supabase db query --remote --yes -f scripts/limpiar-datos-de-prueba.sql
--
-- NO es una migración: no describe el esquema, sino una limpieza puntual de
-- datos. Si se pusiera en supabase/migrations/ se ejecutaría en cualquier
-- entorno nuevo, y ahí no hay nada que limpiar.
--
-- Qué se conserva:
--   - La cuenta real (`loloortega`) y todo lo suyo.
--   - Las 414 obras del catálogo (`data_source = 'catalog'`), que son la
--     semilla y no las creó ningún usuario.
--   - Los géneros, que vienen de seed.sql.
--
-- Qué se borra:
--   - Las demás cuentas de auth.users. En cascada se van su perfil, sus
--     libros, sus lecturas, sus listas, sus contactos, sus bloqueos y sus
--     reportes.
--   - Las obras que esas cuentas dieron de alta a mano, pero solo si quedan
--     sin dueño, sin verificar y sin que nadie las tenga: una obra manual
--     que alguien conserve en su biblioteca no se toca.
--
-- Va en una transacción: o se hace todo o no se hace nada.

begin;

-- La cuenta que se queda. Si no existiera, el script se para en seco antes
-- de borrar nada: más vale fallar que vaciar la base entera.
create temporary table _conservar on commit drop as
  select id from public.profiles where username = 'loloortega';

do $$
begin
  if (select count(*) from _conservar) <> 1 then
    raise exception 'No encuentro la cuenta a conservar: abortado sin borrar nada';
  end if;
end $$;

-- 1. Las cuentas. profiles cuelga de auth.users en cascada, y de profiles
--    cuelgan user_books, reading_sessions, lists, contacts, blocks y reports.
delete from auth.users u
 where u.id not in (select id from _conservar);

-- 2. Las obras manuales que se han quedado huérfanas. `created_by` ya es
--    null (la FK es `on delete set null`), así que el filtro es ese más la
--    garantía de que nadie las tiene ni las ha puesto en una lista.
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

delete from public.editions
 where work_id in (select id from _obras_a_borrar);

-- work_contributors y work_genres sí van en cascada.
delete from public.works
 where id in (select id from _obras_a_borrar);

-- 3. Personas (autores) que se quedan sin ninguna obra. Las creó el alta
--    manual de prueba y ya no apuntan a nada.
delete from public.external_identifiers ei
 where ei.entity_type = 'person'
   and ei.entity_id in (
     select p.id from public.persons p
      where not exists (select 1 from public.work_contributors wc
                         where wc.person_id = p.id));

delete from public.persons p
 where not exists (select 1 from public.work_contributors wc
                    where wc.person_id = p.id);

commit;
