-- El alta de un libro que entra ya leído no se publica (18-12-2026).
--
-- EL PROBLEMA, visto en la beta: cada vez que alguien añadía un libro como
-- "leído", a sus contactos les salían DOS tarjetas seguidas de la misma obra,
-- con 0,3 s de diferencia:
--
--   12:02:17.315  nace user_books          -> "Añadió a su biblioteca (ya leído)"
--   12:02:17.605  nace reading_sessions    -> "Terminó de leer"
--
-- Es un solo hecho escrito en dos tablas, y el feed tiene una vista por tabla
-- (feed_altas / feed_lecturas), así que salían dos eventos. De los dos sobra
-- el alta: la lectura cuenta lo mismo y además lleva la valoración y la
-- reseña.
--
-- POR QUÉ NO SE FILTRA EN LA VISTA, que era lo más corto. Sería RETROACTIVO:
-- un alta de hace meses que la gente ya vio, y sobre la que reaccionó y
-- comentó, desaparecería el día que su dueño leyera el libro. Esas reacciones
-- y comentarios quedarían colgando de un evento que ya no se ve, y
-- `private.feed_alta_visible` dejaría de autorizar escrituras sobre él. La
-- decisión se toma al ESCRIBIR, una sola vez, y lo ya publicado no se toca.
--
-- POR QUÉ UNA MARCA Y NO APAGAR `shared_to_feed` A MANO. Porque esa columna
-- tiene un solo dueño y así tiene que seguir (CLAUDE.md §4.5). El trigger de
-- compartir salta en CADA `update of visibility`, así que cualquier otro que
-- apagara `shared_to_feed` por su cuenta vería su trabajo deshecho la próxima
-- vez que el usuario tocara el toggle de la ficha: la tarjeta duplicada
-- reaparecería en el feed de sus contactos por haber cambiado quién lo ve,
-- que es justo el comportamiento inexplicable que §4.5 quería evitar. Aquí
-- hay un dato nuevo (la marca) y UNA sola regla que lo lee.
--
-- LO QUE NO CAMBIA:
--   * Las filas que ya existen: la columna nace `false` para todas, así que
--     ningún alta ya publicada desaparece.
--   * Las altas de "Lo quiero" y "Pendiente", que siguen publicándose: que
--     alguien quiera leer algo es contenido legítimo del círculo.
--   * Un libro añadido como pendiente y leído DESPUÉS: son dos hechos en dos
--     momentos, y se publican los dos. La marca se fijó al nacer y no cambia.
--   * Ninguna política, ninguna vista y ninguna función de autorización. Esto
--     decide DIFUSIÓN, nunca permiso, igual que §4.5.

alter table public.user_books
  add column alta_redundante boolean not null default false;

comment on column public.user_books.alta_redundante is
  'El libro entró en la biblioteca ya leído, así que su alta no se publica en '
  'el feed: ese hecho lo cuenta la lectura. Se fija al insertar y no cambia.';

-- Igual que `private.compartir_segun_visibilidad`, que se queda tal cual para
-- `reading_sessions`, pero con la marca. Se separa en dos funciones porque
-- `reading_sessions` no tiene `reading_status` ni `alta_redundante`: una sola
-- función con ramas por tabla fallaría en cuanto alguien tocara la rama
-- equivocada.
create function private.compartir_alta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- El estado con el que NACE la fila. Un libro que entra ya leído trae su
    -- lectura detrás (la escribe la misma acción), y es esa lectura la que
    -- se publica.
    new.alta_redundante := (new.reading_status = 'read');
  else
    -- Inmutable: la marca cuenta cómo entró el libro, y eso no cambia. Sin
    -- esto, un update podría encenderla o apagarla y el alta aparecería o
    -- desaparecería del feed sin que nadie lo hubiera pedido.
    new.alta_redundante := old.alta_redundante;
  end if;

  -- La misma regla de §4.5, con la marca: privado no se comparte, y un alta
  -- redundante tampoco. `visibility` es not null al llegar aquí porque los
  -- triggers que la rellenan corren antes (de ahí el `zz_` del nombre).
  new.shared_to_feed := (new.visibility <> 'private') and not new.alta_redundante;
  return new;
end;
$$;

-- El `zz_` sigue sin ser decorativo (§4.5): PostgreSQL dispara los BEFORE del
-- mismo evento en orden alfabético, y este tiene que correr después de
-- `user_books_before_insert`, que rellena `visibility` cuando llega nula. Se
-- añade `alta_redundante` a la lista de columnas vigiladas para que un intento
-- de cambiarla a mano pase por la función y se quede en nada.
drop trigger user_books_zz_compartir on public.user_books;
create trigger user_books_zz_compartir
  before insert or update of visibility, alta_redundante on public.user_books
  for each row execute function private.compartir_alta();
