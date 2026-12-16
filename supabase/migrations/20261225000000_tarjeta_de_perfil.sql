-- La tarjeta de presentación de un perfil (15-12-2026).
--
-- PARA QUÉ. Hoy, el perfil de alguien que no es contacto tuyo enseña su nombre
-- y poco más: `profiles_select` aplica `can_view` sobre `profile_visibility`,
-- así que su bio no se puede leer. El efecto es que los nombres enlazados por
-- toda la app (actividad, comentarios, reacciones y ahora notificaciones)
-- llevan a una pantalla casi vacía, y quien llega no tiene con qué decidir si
-- manda la solicitud. Esta función devuelve lo justo para reconocer a alguien.
--
-- QUÉ DEVUELVE, Y NADA MÁS: username, display_name, bio y la ruta del avatar.
-- No devuelve el email, ni `default_visibility`, ni `share_activity`, ni
-- `profile_visibility`, ni nada de su biblioteca. Es el mismo recorte y el
-- mismo patrón que `reacciones_de_eventos` y `comentarios_de_eventos`
-- (CLAUDE.md §4.13 y §4.16): `security definer` acotado y probado en la base,
-- no una excepción escrita en el frontend.
--
-- POR ID Y EN LOTE porque la usan dos pantallas con necesidades distintas: la
-- ficha de un perfil (uno) y la lista de notificaciones (muchos, y ahí solo se
-- tiene el `actor_id`, porque el join a `profiles` es justo lo que corta RLS).
-- Una consulta por fila sería N+1 en la pantalla que más filas tiene.
--
-- UN BLOQUEO LO TAPA TODO (§4.7): con un bloqueo en cualquier sentido no
-- devuelve esa fila, igual que las otras dos funciones.
--
-- LA FOTO NO SE VE TODAVÍA, A PROPÓSITO. Esto devuelve `avatar_url`, que es la
-- ruta del objeto, no una imagen: para pintarla hay que firmarla, y la firma
-- la decide `private.can_view_avatar`, que sigue aplicando `can_view` sobre el
-- `profile_visibility` del dueño. O sea que a un desconocido se le sigue
-- enseñando el monograma. Cambiar eso significa tocar las políticas de
-- `storage.objects` y rehacer los casos 52-56, y es una decisión aparte: se
-- quiso que esta migración fuese puramente aditiva. La columna se devuelve
-- igualmente para no tener que cambiar la firma el día que se decida.
--
-- ADITIVA: no toca ninguna tabla, ninguna política ni ninguna función que ya
-- existan. Mientras nadie la llame, no cambia nada para nadie.

create function public.tarjetas_de_perfil(p_ids uuid[])
returns table (
  id           uuid,
  username     text,
  display_name text,
  bio          text,
  avatar_url   text
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.bio, p.avatar_url
  from public.profiles p
  where p.id = any (coalesce(p_ids, '{}'::uuid[]))
    -- Hay que haber iniciado sesión: esto no es un directorio público.
    and (select auth.uid()) is not null
    and not private.is_blocked_between(p.id, (select auth.uid()));
$$;

comment on function public.tarjetas_de_perfil(uuid[]) is
  'Tarjeta de presentación (nombre, bio y ruta del avatar) de varios perfiles a la vez. security definer acotado: nunca con un bloqueo de por medio, y solo esos campos.';

revoke execute on function public.tarjetas_de_perfil(uuid[]) from public, anon;
grant execute on function public.tarjetas_de_perfil(uuid[]) to authenticated;
