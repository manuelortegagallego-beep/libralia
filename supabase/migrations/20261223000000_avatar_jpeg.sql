-- La foto de perfil también puede ser JPEG (15-12-2026).
--
-- Fallo real de la beta: en un iPhone, usando la PWA, no se podía poner foto
-- con ninguna imagen. El mensaje era "tu navegador no ha podido convertir esa
-- imagen", que es la comprobación del cliente al ver que el canvas no había
-- devuelto un WebP.
--
-- La causa no es la imagen ni la PWA: **Safari no sabe escribir WebP desde un
-- canvas**, en ninguna versión, ni en el Mac ni en el iPhone. `toBlob` no
-- falla ni devuelve null: el estándar dice que, si no sabe el formato que le
-- piden, devuelva un PNG. Como el bucket solo admitía image/webp, no había
-- salida: todo iPhone se quedaba sin foto.
--
-- La alternativa era meter un codificador de WebP en WebAssembly, que son
-- cientos de KB de dependencia nueva (CLAUDE.md §2) para no ganar nada: a
-- 256x256 un JPEG pesa 15-30 KB, del mismo orden que el WebP, y lo escribe
-- cualquier navegador desde hace veinte años. El cliente intenta WebP y usa
-- JPEG cuando no puede.
--
-- PRIVACIDAD: esto NO toca la autorización. El bucket sigue siendo privado,
-- las cuatro políticas de storage.objects son las mismas y la foto se sigue
-- viendo solo a través de private.can_view_avatar (§4.14). Lo único que
-- cambia es qué bytes se admiten dentro, y el tope de 300 KB sigue igual.

update storage.buckets
   set allowed_mime_types = array['image/webp', 'image/jpeg']
 where id = 'avatars';

comment on column public.profiles.avatar_url is
  'Ruta del objeto en el bucket privado "avatars" (uuid/nombre.webp o .jpg), no una URL. Se firma al pintarla.';
