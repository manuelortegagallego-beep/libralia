-- Pasa a 'contacts' todo lo que estaba en 'private'.
--
-- Decidido por el responsable del proyecto el 13-12-2026, después de ver que
-- en producción la única cuenta real es la suya (3 libros): el resto de
-- perfiles los crearon los smokes de Playwright. No hay datos privados de
-- terceros que se puedan exponer con esto.
--
-- Acompaña a 20261216000000_default_visibility_contactos.sql, que cambió el
-- valor por defecto. Aquella dejó a propósito las filas existentes como
-- estaban; esta las alinea.
--
-- 'public' NO se toca: una fila que alguien dejó pública sigue pública.
--
-- El orden importa. Un trigger impide que una lectura sea más pública que su
-- libro (CLAUDE.md §4.3), así que los libros se suben primero; si no, la
-- subida de las lecturas quedaría recortada al nivel del libro.

-- 1. Libros y wishlist
update public.user_books
   set visibility = 'contacts'
 where visibility = 'private';

update public.user_books
   set wishlist_visibility = 'contacts'
 where wishlist_visibility = 'private';

-- 2. Lecturas (valoración y reseña). La nota personal nunca se enseña,
--    pase lo que pase con la visibilidad: no depende de esta columna.
update public.reading_sessions
   set visibility = 'contacts'
 where visibility = 'private';

-- 3. Listas
update public.lists
   set visibility = 'contacts'
 where visibility = 'private';

-- 4. Y la preferencia del perfil, para que lo que se dé de alta a partir de
--    ahora nazca igual.
update public.profiles
   set default_visibility = 'contacts'
 where default_visibility = 'private';
