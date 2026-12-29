-- URGENTE: el trigger del slug impedía dar de alta cualquier libro de
-- catálogo (29-12-2026, mismo día que se creó).
--
-- SÍNTOMA: "No hemos podido guardar el libro. Inténtalo de nuevo." al añadir
-- un libro desde la búsqueda. Visto en producción al intentar guardar «Hija
-- de humo y hueso».
--
-- CAUSA: `private.works_slug()` se creó SIN `security definer`, así que corría
-- con los permisos de quien insertaba —`service_role`, que es quien hace las
-- altas de catálogo (`catalogo-alta.ts`)— y ese rol NO tiene `usage` sobre el
-- esquema `private`:
--
--   ERROR: 42501: permission denied for schema private
--   QUERY: new.slug := private.slug_libre(...)
--
-- Es el QUINTO tropiezo de este proyecto con el mismo muro: en este esquema
-- los privilegios son explícitos y NO se heredan (§9: `delete` sobre
-- `work_genres`, `update` sobre `works` y `editions`, `select` sobre
-- `notifications`, `delete` sobre `external_identifiers`). Y la lección nueva
-- es que el muro no es solo de tablas: también de esquemas.
--
-- EL ARREGLO ES `security definer set search_path = ''`, que es lo que llevan
-- TODOS los demás triggers de `private` desde el esquema inicial
-- (`compartir_segun_visibilidad`, `handle_new_user`, `can_view`…). Se eligió
-- eso y no `grant usage on schema private to service_role` a propósito: el
-- esquema `private` está cerrado precisamente para que nadie de fuera llegue
-- a él, y abrirlo entero para arreglar un trigger sería ensanchar la
-- superficie en vez de corregir el descuido. `search_path = ''` obliga a
-- cualificar los nombres, que ya lo estaban.
--
-- NO ES UN PROBLEMA DE AUTORIZACIÓN (§4.1): el trigger escribe un slug a
-- partir de un título que ya era público. NINGUNA POLÍTICA CAMBIA.
--
-- CÓMO SE CAZÓ, para la próxima: reproduciendo el insert tal cual dentro de
-- una transacción con `set local role service_role` y `rollback`. El mensaje
-- de la aplicación no decía nada; el de PostgreSQL lo decía todo.

create or replace function private.works_slug()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.slug is null and not (new.data_source = 'user' and new.verified is not true) then
    new.slug := private.slug_libre(coalesce(new.title_es, new.original_title), new.id);
  end if;
  return new;
end;
$$;
