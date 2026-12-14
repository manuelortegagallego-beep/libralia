-- Foto de perfil (14-12-2026).
--
-- La columna profiles.avatar_url existía desde el esquema inicial pero nadie
-- la escribía: en toda la app se enseñaba el monograma con la inicial. Aquí
-- se le pone debajo lo que le faltaba, un sitio donde guardar la imagen.
--
-- PRIVACIDAD (CLAUDE.md §4.1): el bucket es PRIVADO. Un bucket público
-- serviría cualquier foto a quien tuviera la URL, y eso es autorización por
-- secreto, no por RLS. Con el bucket privado, la foto se pide con una URL
-- firmada que solo se consigue si las políticas de storage.objects dejan
-- leer ese objeto, y esas políticas usan la misma regla de siempre:
-- private.can_view sobre el profile_visibility de su dueño.
--
-- La ruta del objeto es "<uuid del usuario>/<nombre>.webp": la primera
-- carpeta dice de quién es la foto, y es lo que miran las políticas.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 307200, array['image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ¿Puedo ver la foto de este usuario? Misma regla que su perfil.
-- security definer para leer profile_visibility sin pasar por la RLS de
-- profiles, igual que el resto de funciones de private.
create function private.can_view_avatar(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select private.can_view(p.id, p.profile_visibility)
     from public.profiles p where p.id = owner),
    false
  );
$$;

grant execute on function private.can_view_avatar(uuid) to anon, authenticated;

-- Quién es el dueño de un objeto, según su primera carpeta. Si la ruta no
-- empieza por un uuid, no es de nadie y no se ve.
create function private.avatar_owner(nombre text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when (storage.foldername(nombre))[1] ~
         '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((storage.foldername(nombre))[1])::uuid
  end;
$$;

grant execute on function private.avatar_owner(text) to anon, authenticated;

-- Ver: la tuya siempre, y la de quien su perfil te deje ver.
create policy "avatares_select" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'avatars'
    and private.can_view_avatar(private.avatar_owner(name))
  );

-- Escribir: solo dentro de tu propia carpeta.
create policy "avatares_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and private.avatar_owner(name) = (select auth.uid())
  );

create policy "avatares_update" on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and private.avatar_owner(name) = (select auth.uid())
  )
  with check (
    bucket_id = 'avatars'
    and private.avatar_owner(name) = (select auth.uid())
  );

create policy "avatares_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and private.avatar_owner(name) = (select auth.uid())
  );

-- avatar_url guarda la RUTA dentro del bucket, no una URL: las URLs firmadas
-- caducan, así que guardarlas no serviría de nada. El nombre lleva un sufijo
-- al azar para que al cambiar la foto el navegador no siga enseñando la
-- anterior.
comment on column public.profiles.avatar_url is
  'Ruta del objeto en el bucket privado "avatars" (uuid/nombre.webp), no una URL. Se firma al pintarla.';
