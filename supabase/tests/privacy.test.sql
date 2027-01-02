-- Matriz de privacidad con cuatro usuarios ficticios.
--   Alice (A): dueña de los libros
--   Bob   (B): se siguen Alice y el (seguimiento aceptado en los dos sentidos)
--   Carol (C): desconocida
--   Dave  (D): se seguian, y luego es bloqueado
--
-- 31-12-2026: `contacts` dejo de existir como vinculo y su sitio lo ocupa
-- `follows`, que es UNILATERAL. Un contacto aceptado de antes son DOS filas,
-- una por sentido, que es justo lo que hace la migracion con los datos reales
-- y lo que deja la matriz diciendo lo mismo que decia. El enum de visibilidad
-- NO cambia: 'contacts' se queda en la base y se lee «Seguidores».
--
-- Truco: las aserciones de pgTAP se ejecutan siempre como superusuario. Dentro de cada rol solo se
-- ejecuta la consulta y su resultado se guarda en un parámetro (test.*), así evitamos problemas de
-- permisos con las tablas temporales de pgTAP al cambiar de rol.

begin;
create extension if not exists pgtap with schema extensions;
select plan(201);

-- ---------------------------------------------------------------- datos
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@test.local', '{"username":"alice"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@test.local',   '{"username":"bob"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carol@test.local', '{"username":"carol"}'),
  ('00000000-0000-0000-0000-00000000000d', 'dave@test.local',  '{"username":"dave"}');

insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000001', 'Libro publico'),
  ('10000000-0000-0000-0000-000000000002', 'Libro contactos'),
  ('10000000-0000-0000-0000-000000000003', 'Libro privado'),
  ('10000000-0000-0000-0000-000000000004', 'Libro extra');

-- Alta manual de Alice, sin verificar: para las pruebas de search_works.
insert into public.works (id, original_title, data_source, verified, created_by) values
  ('10000000-0000-0000-0000-000000000006', 'Manuscrito sin verificar', 'user', false,
   '00000000-0000-0000-0000-00000000000a');

-- Para los casos 129-131. Van como 'catalog' A PROPOSITO: el default de
-- works.data_source es 'user' sin verificar, y entonces el filtro de
-- 20261215000000 las esconderia y las tres pruebas darian 0 sin probar nada.
-- Son obras de Google, que es justo de donde salen los titulos largos.
--
-- El par esta elegido: buscando "Maldita Roma",
--   - el titulo largo entra SOLO por la rama nueva
--     (strict_word_similarity = 1, similarity = 0,236 < 0,3)
--   - "Maldito Karma" entra SOLO por la rama vieja
--     (similarity = 0,35 > 0,3, strict_word_similarity = 0,40 < 0,5)
-- asi que una sola busqueda prueba las dos mitades.
insert into public.works (id, original_title, data_source, verified) values
  ('10000000-0000-0000-0000-000000000050',
   'Maldita Roma (Serie Julio Cesar 2): La conquista del poder de Julio Cesar',
   'catalog', true),
  ('10000000-0000-0000-0000-000000000051', 'Maldito Karma', 'catalog', true),
  -- El titulo a secas, para el caso 132: con el titulo largo delante los dos
  -- puntuan 1,0 y hay que desempatar.
  ('10000000-0000-0000-0000-000000000053', 'Maldita Roma', 'catalog', true);

-- Y una manual sin verificar, tambien de titulo largo, para el caso 131.
insert into public.works (id, original_title, data_source, verified, created_by) values
  ('10000000-0000-0000-0000-000000000052',
   'Cuaderno secreto (Serie inventada 1): lo que nadie ha verificado todavia',
   'user', false, '00000000-0000-0000-0000-00000000000a');

insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000001', 'read', 'owned', 'public'),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000002', 'read', 'owned', 'contacts'),
  ('b0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000003', 'read', 'owned', 'private');

-- s1: libro público, lectura pública | s2: libro contactos, lectura contactos
-- s3: libro público, pero la lectura (valoración/reseña) es privada
insert into public.reading_sessions (id, user_book_id, user_id, finished_on, outcome, rating, visibility) values
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-00000000000a', '2026-01-01', 'finished', 4.5, 'public'),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-00000000000a', '2026-02-01', 'finished', 3, 'contacts'),
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-00000000000a', '2026-03-01', 'finished', 5, 'private');

-- Dos filas por pareja: Bob ve lo de Alice porque BOB SIGUE A ALICE, y Alice
-- ve la actividad de Bob porque ALICE SIGUE A BOB. Con una sola no bastaria,
-- y esa es toda la diferencia con el modelo de antes.
insert into public.follows (follower_id, followee_id, status) values
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 'accepted'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'accepted'),
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a', 'accepted'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d', 'accepted');

-- ---------------------------------------------------------------- visibilidad de libros
-- 1. Alice ve sus 3 libros
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 3, '1. Alice ve sus 3 libros');

-- 2. Bob, que sigue a Alice, ve el publico y el de seguidores
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '2. Bob, que sigue a Alice, ve 2 libros: publico y de seguidores');

-- 3. Carol (desconocida) solo ve el público
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '3. Carol solo ve el libro público');

-- 4. Anónimo (perfil público sin sesión) solo ve el público
-- Contamos solo los libros de Alice (no la tabla entera): en una base de
-- datos compartida con otros datos de prueba, un conteo global sería frágil.
set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books
  where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '4. Un anónimo solo ve el libro público');

-- 5. Dave, mientras la sigue, ve 2
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '5. Dave, mientras sigue a Alice, ve 2 libros');

-- ---------------------------------------------------------------- detalle de lecturas
-- 6. Bob ve las lecturas publica y de seguidores, NO la privada de un libro publico
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.reading_sessions where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '6. Bob ve 2 lecturas (no la privada, aunque el libro sea público)');

-- 7. Carol solo ve la lectura pública
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.reading_sessions where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '7. Carol ve 1 lectura');

-- ---------------------------------------------------------------- escritura
-- 8. Bob no puede modificar el libro de Alice (0 filas afectadas, sin error)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
update public.user_books set reading_status = 'abandoned' where id = 'b0000000-0000-0000-0000-000000000001';
reset role;
select is((select reading_status::text from public.user_books where id = 'b0000000-0000-0000-0000-000000000001'),
          'read', '8. Bob no puede modificar libros de Alice');

-- 9. Bob no puede insertar un libro a nombre de Alice (RLS: 42501)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.user_books (user_id, work_id, reading_status, ownership, visibility)
    values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000004', 'read', 'owned', 'public');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '9. Bob no puede insertar libros a nombre de Alice');

-- ---------------------------------------------------------------- reglas de integridad
-- 10. Una lectura no puede ser más pública que su libro (libro "contactos", lectura "public")
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reading_sessions (user_book_id, user_id, finished_on, outcome, visibility)
    values ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', '2026-04-01', 'finished', 'public');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '23514', '10. Lectura más pública que su libro: rechazada');

-- 11. No se puede valorar una lectura que no está terminada
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reading_sessions (user_book_id, user_id, outcome, rating, visibility)
    values ('b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'reading', 3, 'private');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '23514', '11. Valorar una lectura no terminada: rechazado');

-- ---------------------------------------------------------------- bloqueos
-- Alice bloquea a Dave
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d');
reset role;

-- 12. El bloqueo NO elimina el seguimiento (19-12-2026, y sigue igual con el
-- modelo de seguir del 31-12-2026). Decia «contacto» y ahora dice
-- «seguimiento»: la regla es la misma y lo que ha cambiado es la tabla.
-- Lo que protege es can_view, que mira el bloqueo ANTES que el seguimiento;
-- borrar la fila era redundante y destructivo. Que siga protegiendo con el
-- vinculo en pie lo demuestran los casos 13, 14, 32, 55 y 81, no este.
select is((select count(*)::int from public.follows
           where follower_id = '00000000-0000-0000-0000-00000000000d'
             and followee_id = '00000000-0000-0000-0000-00000000000a'),
          1, '12. Bloquear deja el seguimiento en pie (lo tapa can_view, no se borra)');

-- 13. Dave bloqueado no ve nada de Alice, ni siquiera lo público
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '13. Dave bloqueado no ve ni lo público');

-- 14. Dave bloqueado no puede encontrar a Alice por username
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.find_user_by_username('alice'))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '14. Dave bloqueado no encuentra a Alice');

-- 15. Carol sí encuentra a Alice (comprueba que la función funciona)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.find_user_by_username('alice'))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '15. Carol encuentra a Alice por username');

-- ---------------------------------------------------------------- cascada de visibilidad
-- 16. Si Alice hace privado un libro público, sus lecturas públicas pasan a privadas
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
update public.user_books set visibility = 'private' where id = 'b0000000-0000-0000-0000-000000000001';
reset role;
select is((select visibility::text from public.reading_sessions where id = 'c0000000-0000-0000-0000-000000000001'),
          'private', '16. Al hacer privado el libro, la lectura pública pasa a privada');

-- ---------------------------------------------------------------- wishlist/pendiente: visibilidad independiente
-- Dos libros en wishlist de Alice, con `visibility` (irrelevante aquí) al revés
-- de `wishlist_visibility` (la que de verdad manda para reading_status = 'to_read').
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility, wishlist_visibility) values
  ('b0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000004', 'to_read', 'not_owned', 'private', 'public');

-- 17. Carol (desconocida) ve la wishlist pública de Alice aunque `visibility` sea privada
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where id = 'b0000000-0000-0000-0000-000000000004')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '17. Carol ve la wishlist pública aunque `visibility` sea privada');

-- 18. Si Alice hace privada la wishlist (wishlist_visibility), Carol deja de verla
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
update public.user_books set wishlist_visibility = 'private' where id = 'b0000000-0000-0000-0000-000000000004';
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where id = 'b0000000-0000-0000-0000-000000000004')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '18. Al hacer privada la wishlist, Carol deja de verla');

-- ---------------------------------------------------------------- reportes
-- 19. Carol puede reportar a Alice (insert permitido)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reports (reporter_id, target_user_id, reason)
    values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'motivo de prueba');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'none', '19. Carol puede reportar a Alice');

-- 20. Ni siquiera Carol puede ver los reportes que ella misma ha mandado (sin política de SELECT)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.reports)::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '20. Nadie puede leer reportes por la API (solo Studio, sin RLS)');

-- 21. Un anónimo no puede reportar (no hay política de insert para anon)
set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
do $$ begin
  begin
    insert into public.reports (reporter_id, target_user_id, reason)
    values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'motivo');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select isnt(current_setting('test.err'), 'none', '21. Un anónimo no puede reportar');

-- 22. Nadie puede reportarse a sí mismo (check constraint)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reports (reporter_id, target_user_id, reason)
    values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'motivo');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '23514', '22. Nadie puede reportarse a sí mismo');

-- ---------------------------------------------------------------- feed de contactos
-- Bob (contacto de Alice) activa "compartir actividad", añade un libro y lo
-- termina con valoración, visible para contactos.
update public.profiles set share_activity = true where id = '00000000-0000-0000-0000-00000000000b';
insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000005', 'Libro de Bob');
-- Nace 'to_read' y la lectura de abajo lo pasa a 'read', que es el caso real
-- de "lo tenia pendiente y lo he leido": ahi SI hay dos hechos y dos eventos.
-- Antes nacia ya 'read', y desde el 18-12-2026 eso marca el alta como
-- redundante y no se publica (casos 93-97), con lo que este bloque dejaria de
-- probar lo que quiere probar.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility, shared_to_feed) values
  ('b0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b',
   '10000000-0000-0000-0000-000000000005', 'to_read', 'owned', 'contacts', true);
insert into public.reading_sessions (id, user_book_id, user_id, finished_on, outcome, rating, visibility, shared_to_feed) values
  ('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000005',
   '00000000-0000-0000-0000-00000000000b', '2026-05-01', 'finished', 4, 'contacts', true);

-- 23. Alice ve la alta de Bob en su feed
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.feed_altas where actor_id = '00000000-0000-0000-0000-00000000000b')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '23. Alice ve la alta de Bob en el feed');

-- 24. Alice ve la lectura de Bob en su feed
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.feed_lecturas where actor_id = '00000000-0000-0000-0000-00000000000b')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '24. Alice ve la lectura de Bob en el feed');

-- 25. Si Bob desactiva "compartir actividad", desaparece del feed de Alice
update public.profiles set share_activity = false where id = '00000000-0000-0000-0000-00000000000b';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.feed_altas where actor_id = '00000000-0000-0000-0000-00000000000b')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '25. Bob sin "compartir actividad" no aparece en el feed');

-- 26. Carol (no es contacto de Bob) no ve su actividad aunque la comparta
update public.profiles set share_activity = true where id = '00000000-0000-0000-0000-00000000000b';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.feed_altas where actor_id = '00000000-0000-0000-0000-00000000000b')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '26. Carol, que no es contacto de Bob, no ve su actividad');

-- 27 y 28: aunque "compartir actividad" esté activo y sean contactos, una
-- alta/lectura concreta con shared_to_feed = false no aparece en el feed
-- (el usuario tiene que confirmarlo evento a evento).
update public.profiles set share_activity = true where id = '00000000-0000-0000-0000-00000000000b';
update public.user_books set shared_to_feed = false where id = 'b0000000-0000-0000-0000-000000000005';
update public.reading_sessions set shared_to_feed = false where id = 'c0000000-0000-0000-0000-000000000004';

set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.feed_altas where actor_id = '00000000-0000-0000-0000-00000000000b')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '27. Alta sin shared_to_feed no aparece en el feed aunque haya "compartir actividad"');

set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.feed_lecturas where actor_id = '00000000-0000-0000-0000-00000000000b')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '28. Lectura sin shared_to_feed no aparece en el feed aunque haya "compartir actividad"');

update public.user_books set shared_to_feed = true where id = 'b0000000-0000-0000-0000-000000000005';
update public.reading_sessions set shared_to_feed = true where id = 'c0000000-0000-0000-0000-000000000004';

-- ---------------------------------------------------------------- listas
-- Alice crea 3 listas (privada, contactos, pública), cada una con 1 libro.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
insert into public.lists (id, user_id, name, visibility) values
  ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Lista privada', 'private'),
  ('d0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Lista contactos', 'contacts'),
  ('d0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'Lista publica', 'public');
insert into public.list_items (list_id, work_id) values
  ('d0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001');
reset role;

-- 29. Alice ve sus 3 listas
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.lists where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 3, '29. Alice ve sus 3 listas');

-- 30. Bob (contacto) ve 2 listas: contactos y pública
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.lists where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '30. Bob (contacto) ve 2 listas: contactos y pública');

-- 31. Carol (desconocida) solo ve la lista pública
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.lists where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '31. Carol solo ve la lista pública');

-- 32. Dave, bloqueado, no ve ninguna lista (ni la pública)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.lists where user_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '32. Dave (bloqueado) no ve ninguna lista');

-- 33. Carol ve los items de la lista pública (vía su policy, no la de lists)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.list_items
  where list_id = 'd0000000-0000-0000-0000-000000000003')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '33. Carol ve el libro de la lista pública de Alice');

-- 34. Carol no puede añadir un libro a una lista de Alice (RLS: 42501)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.list_items (list_id, work_id)
    values ('d0000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '34. Carol no puede añadir libros a la lista de Alice');

-- 35. Al hacer privada la lista pública, Carol deja de verla
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
update public.lists set visibility = 'private' where id = 'd0000000-0000-0000-0000-000000000003';
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.lists where id = 'd0000000-0000-0000-0000-000000000003')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '35. Al hacer privada la lista pública, Carol deja de verla');

-- 36. Carol no ve en el buscador el alta manual sin verificar de Alice
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.search_works('Manuscrito sin verificar', 10))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '36. Carol no ve el alta manual sin verificar de Alice en el buscador');

-- 37. Alice sí ve en el buscador su propia alta manual sin verificar
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.search_works('Manuscrito sin verificar', 10))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '37. Alice sí ve su propia alta manual sin verificar en el buscador');

-- ------------------------------------------- visibilidad por defecto (CLAUDE.md §4.4)
-- Desde el 31-12-2026 un perfil nuevo nace en 'public' y de ahi lo copian los
-- triggers de user_books y lists. ESTOS DOS CASOS DECIAN 'contacts' y se
-- reescriben, no se silencian: era el valor del 13-12-2026, derogado al pasar
-- al modelo abierto. La regla de §4.4 no cambia —lo nuevo hereda del perfil,
-- nunca del codigo de la interfaz—; lo que cambia es con que nace el perfil.
-- Siguen siendo el candado: si alguien toca el valor por defecto, saltan.

-- 38. Un perfil nuevo nace publico
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000e', 'eve@test.local', '{"username":"eve"}');
select is(
  (select default_visibility::text from public.profiles
   where id = '00000000-0000-0000-0000-00000000000e'),
  'public',
  '38. Un perfil nuevo nace con la visibilidad por defecto en publico'
);

-- 39. Un libro nuevo sin visibilidad explícita hereda la del perfil
insert into public.user_books (id, user_id, work_id, reading_status, ownership) values
  ('b0000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-00000000000e',
   '10000000-0000-0000-0000-000000000004', 'to_read', 'not_owned');
select is(
  (select visibility::text from public.user_books
   where id = 'b0000000-0000-0000-0000-000000000009'),
  'public',
  '39. Un libro nuevo hereda la visibilidad por defecto del perfil'
);

-- 40. Quien pone su perfil en privado sigue dando de alta libros privados
update public.profiles set default_visibility = 'private'
  where id = '00000000-0000-0000-0000-00000000000e';
insert into public.user_books (id, user_id, work_id, reading_status, ownership) values
  ('b0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000e',
   '10000000-0000-0000-0000-000000000005', 'to_read', 'not_owned');
select is(
  (select visibility::text from public.user_books
   where id = 'b0000000-0000-0000-0000-00000000000a'),
  'private',
  '40. Con el perfil en privado, el libro nuevo nace privado'
);

-- --------------------------------------- compartir actividad (CLAUDE.md §4.12)
-- Desde el 14-12-2026 una cuenta nueva nace con share_activity = true. Eso
-- solo decide si se PREGUNTA por cada evento; compartir sigue siendo un sí
-- explícito por alta o lectura, así que estas dos pruebas vigilan las dos
-- mitades: que el valor por defecto no se vuelva a cambiar sin querer, y que
-- encenderlo no marque nada como compartido por su cuenta.

-- 41. Una cuenta nueva nace con "compartir mi actividad" activado
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000f', 'frank@test.local', '{"username":"frank"}');
select is(
  (select share_activity from public.profiles
   where id = '00000000-0000-0000-0000-00000000000f'),
  true,
  '41. Una cuenta nueva nace compartiendo actividad'
);

-- 42. Y un alta suya nace ya compartida, sin pantalla de confirmación.
-- Hasta el 16-12-2026 este caso afirmaba lo contrario ("nace sin compartir"),
-- porque compartir era una decisión aparte que se preguntaba una por una. Al
-- fundirla con el toggle de visibilidad, lo que nace con la visibilidad por
-- defecto del perfil (contacts) nace compartido. El caso no se ha silenciado:
-- se ha reescrito para decir lo que ahora es verdad.
insert into public.user_books (id, user_id, work_id, reading_status, ownership) values
  ('b0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000f',
   '10000000-0000-0000-0000-000000000004', 'to_read', 'not_owned');
select is(
  (select shared_to_feed from public.user_books
   where id = 'b0000000-0000-0000-0000-00000000000b'),
  true,
  '42. Con el interruptor encendido, un alta nace ya compartida'
);

-- --------------------------------------- reacciones al feed (CLAUDE.md §4.13)
-- Solo se puede reaccionar a un evento que de verdad está en tu feed, y la
-- base lo vuelve a comprobar en cada escritura: no basta con que la interfaz
-- enseñe el botón. En este punto Bob comparte actividad, su alta
-- b...005 y su lectura c...004 están marcadas como compartidas, Alice es su
-- contacto y Carol no conoce a nadie.

-- 43. Alice, contacto de Bob, puede reaccionar a su alta
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reaction_altas (event_id, user_id, kind)
    values ('b0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', 'like');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'none', '43. Alice puede reaccionar al alta de Bob, que ve en su feed');

-- 44. Carol, que no es contacto de Bob, no puede reaccionar
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reaction_altas (event_id, user_id, kind)
    values ('b0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000c', 'like');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '44. Carol no puede reaccionar a un evento que no ve');

-- 45. Bob no puede reaccionar a su propio evento (el feed no enseña lo propio)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reaction_altas (event_id, user_id, kind)
    values ('b0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', 'love');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '45. Bob no puede reaccionar a su propio evento');

-- 46. Nadie reacciona en nombre de otro
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reaction_altas (event_id, user_id, kind)
    values ('b0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000c', 'like');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '46. Alice no puede reaccionar en nombre de Carol');

-- 47. Bob, autor del evento, ve la reacción de Alice
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.reaction_altas
  where event_id = 'b0000000-0000-0000-0000-000000000005')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '47. Bob ve quién ha reaccionado a su alta');

-- 48. Carol no ve las reacciones de un evento que no ve
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.reaction_altas
  where event_id = 'b0000000-0000-0000-0000-000000000005')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '48. Carol no ve las reacciones de un evento ajeno');

-- 49. Lo mismo vale para las lecturas
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reaction_lecturas (event_id, user_id, kind)
    values ('c0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 'also_read');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'none', '49. Alice puede reaccionar a la lectura de Bob');

-- 50. Bob ve el NOMBRE de quien ha reaccionado (decisión del 14-12-2026)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select string_agg(username, ',' order by username)
  from public.reacciones_de_eventos(
    array['b0000000-0000-0000-0000-000000000005']::uuid[],
    array['c0000000-0000-0000-0000-000000000004']::uuid[])), ''), true); end $$;
reset role;
select is(current_setting('test.s'), 'alice,alice', '50. Bob ve el nombre de quien reacciona a sus eventos');

-- 51. Carol no saca ningún nombre de un evento que no ve
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select string_agg(username, ',' order by username)
  from public.reacciones_de_eventos(
    array['b0000000-0000-0000-0000-000000000005']::uuid[],
    array['c0000000-0000-0000-0000-000000000004']::uuid[])), ''), true); end $$;
reset role;
select is(current_setting('test.s'), '', '51. Carol no saca nombres de un evento que no ve');

-- --------------------------------------- foto de perfil (CLAUDE.md §4.14)
-- El bucket "avatars" es privado: la foto se sirve con una URL firmada que
-- solo se consigue si las políticas de storage.objects dejan leer el objeto,
-- y esas usan la misma regla que el perfil (private.can_view sobre
-- profile_visibility, que desde el 31-12-2026 nace en 'public').
insert into storage.objects (bucket_id, name) values
  ('avatars', '00000000-0000-0000-0000-00000000000a/foto.webp');

-- 52. Alice ve su propia foto
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from storage.objects
  where bucket_id = 'avatars'
    and name = '00000000-0000-0000-0000-00000000000a/foto.webp')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '52. Alice ve su propia foto de perfil');

-- 53. Bob, que sigue a Alice, ve su foto
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from storage.objects
  where bucket_id = 'avatars'
    and name = '00000000-0000-0000-0000-00000000000a/foto.webp')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '53. Bob, que sigue a Alice, ve su foto');

-- 54. Carol, desconocida, SI ve la foto de Alice (31-12-2026).
-- DECIA LO CONTRARIO y se reescribe, no se silencia: hasta hoy a un
-- desconocido se le ensenaba el monograma. Desde que existe el directorio de
-- personas, quien esta en el ensena su cara a quien tenga sesion, porque una
-- lista de resultados en monogramas no sirve para reconocer a nadie. El
-- bloqueo sigue mandando por encima: lo demuestra el 55, que no cambia.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from storage.objects
  where bucket_id = 'avatars'
    and name = '00000000-0000-0000-0000-00000000000a/foto.webp')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '54. Carol ve la foto de Alice, que esta en el directorio');

-- 55. Dave, bloqueado, tampoco (aunque fuera contacto antes)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from storage.objects
  where bucket_id = 'avatars'
    and name = '00000000-0000-0000-0000-00000000000a/foto.webp')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '55. Dave (bloqueado) no ve la foto de Alice');

-- 56. Nadie escribe en la carpeta de otro
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('avatars', '00000000-0000-0000-0000-00000000000a/intruso.webp');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '56. Carol no puede subir una foto a la carpeta de Alice');

-- --------------------------------------- notificaciones (CLAUDE.md §4.15)
-- Nacen de triggers, nunca de la API: la tabla no tiene política de insert.
-- Solo las ve su destinatario. Se usan Eve y Frank, que no arrastran
-- contactos de las pruebas anteriores.

-- 57. Al pedir seguir a un perfil PRIVADO, le llega una notificacion.
-- Frank se cierra primero: con el perfil publico, que es el valor por defecto
-- desde el 31-12-2026, el trigger acepta el seguimiento al momento y lo que
-- llega es 'seguidor', no 'contact_request'. Esa es la rama nueva y la prueba
-- el caso 178.
update public.profiles set profile_visibility = 'contacts'
 where id = '00000000-0000-0000-0000-00000000000f';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true); end $$;
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000f');
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where kind = 'contact_request'
    and actor_id = '00000000-0000-0000-0000-00000000000e')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '57. La solicitud de seguimiento avisa a quien la recibe');

-- 58. Quien la manda no ve la notificación del otro
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications)::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '58. Eve no ve las notificaciones que ha provocado');

-- 59. Nadie puede escribir una notificación desde la API
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.notifications (user_id, actor_id, kind)
    values ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000000e', 'apuntado');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '59. Nadie puede crear una notificación desde la API');

-- 60. El destinatario puede marcarla como leída
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true); end $$;
update public.notifications set read_at = now()
  where user_id = '00000000-0000-0000-0000-00000000000f';
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where user_id = '00000000-0000-0000-0000-00000000000f' and read_at is not null)::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '60. Puedes marcar como leída tu notificación');

-- 61. Pero no la de otro: el update no alcanza a ninguna fila
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true); end $$;
update public.notifications set read_at = null
  where user_id = '00000000-0000-0000-0000-00000000000f';
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
update public.notifications set read_at = now();
reset role;
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-0000-0000-00000000000f' and read_at is not null),
  0,
  '61. Carol no puede marcar como leídas las notificaciones de Frank'
);

-- 62. Aceptar la solicitud avisa a quien la mandó
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true); end $$;
update public.follows set status = 'accepted'
  where follower_id = '00000000-0000-0000-0000-00000000000e'
    and followee_id = '00000000-0000-0000-0000-00000000000f';
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where kind = 'contact_accepted')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '62. Aceptar la solicitud avisa a quien la mandó');

-- 63. Una reacción avisa al dueño del evento (Alice reaccionó en el caso 43)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where kind in ('reaction_alta', 'reaction_lectura')
    and actor_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '63. Las reacciones avisan al dueño del alta y de la lectura');

-- 64. El aviso guarda QUÉ reacción fue, para poder decir "también le gusta"
-- en vez de "ha reaccionado". Alice dio 'like' al alta de Bob en el caso 43.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.txt', (select reaction_kind::text from public.notifications
  where kind = 'reaction_alta'
    and actor_id = '00000000-0000-0000-0000-00000000000a'), true); end $$;
reset role;
select is(current_setting('test.txt'), 'like', '64. El aviso guarda el tipo de reacción');

-- 65. Cambiar de reacción cambia el aviso: es un update, no una fila nueva
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
update public.reaction_altas set kind = 'love'
  where event_id = 'b0000000-0000-0000-0000-000000000005'
    and user_id = '00000000-0000-0000-0000-00000000000a';
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.txt', (select reaction_kind::text from public.notifications
  where kind = 'reaction_alta'
    and actor_id = '00000000-0000-0000-0000-00000000000a'), true); end $$;
reset role;
select is(current_setting('test.txt'), 'love', '65. Cambiar de reacción actualiza el aviso');

-- 66. Y retirarla se lleva el aviso: si ya no le gusta, no puede seguir
-- diciendo que le gusta.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
delete from public.reaction_altas
  where event_id = 'b0000000-0000-0000-0000-000000000005'
    and user_id = '00000000-0000-0000-0000-00000000000a';
reset role;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where kind = 'reaction_alta'
    and actor_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '66. Quitar la reacción retira el aviso');

-- ------------------------------------ comentarios en Actividad (§4.16)
-- Carol y Bob se siguen, pero Carol NO sigue a Alice: es la pieza que hace
-- falta para probar la decisión del 15-12-2026, que quien ve un evento ve
-- todos sus comentarios aunque no conozca a quien los escribió.
insert into public.follows (follower_id, followee_id, status) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', 'accepted'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'accepted');

-- 67. Alice, que ve el alta de Bob en su feed, puede comentarla
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.comment_altas (id, event_id, author_id, body, spoiler)
    values ('e0000000-0000-0000-0000-000000000001',
            'b0000000-0000-0000-0000-000000000005',
            '00000000-0000-0000-0000-00000000000a', 'Que ganas de leerlo', false);
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'none', '67. Alice puede comentar un evento que ve en su feed');

-- 68. Y el comentario avisa al dueño del evento
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where kind = 'comment_alta'
    and user_id = '00000000-0000-0000-0000-00000000000b'
    and actor_id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '68. Comentar avisa al dueño del evento');

-- 69. Carol, contacto de Bob pero NO de Alice, lee el comentario de Alice.
-- Decisión expresa del 15-12-2026: comentar es público dentro del círculo
-- del autor del evento.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select string_agg(username, ',' order by username)
  from public.comentarios_de_eventos(
    array['b0000000-0000-0000-0000-000000000005']::uuid[], '{}'::uuid[])), ''), true); end $$;
reset role;
select is(current_setting('test.s'), 'alice', '69. Quien ve el evento ve los comentarios de quien no es contacto suyo');

-- 70. Eve, que no ve ese evento, no puede comentarlo
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.comment_altas (event_id, author_id, body)
    values ('b0000000-0000-0000-0000-000000000005',
            '00000000-0000-0000-0000-00000000000e', 'Hola');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '70. Quien no ve el evento no puede comentarlo');

-- 71. Nadie comenta en nombre de otro
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.comment_altas (event_id, author_id, body)
    values ('b0000000-0000-0000-0000-000000000005',
            '00000000-0000-0000-0000-00000000000c', 'No soy yo');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '71. Nadie comenta en nombre de otro');

-- 72. El límite de 240 lo impone la base, no el formulario
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.comment_altas (event_id, author_id, body)
    values ('b0000000-0000-0000-0000-000000000005',
            '00000000-0000-0000-0000-00000000000a', repeat('a', 241));
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '23514', '72. Más de 240 caracteres: lo rechaza la base');

-- 73. Carol no puede borrar el comentario de Alice: no es suyo ni es su evento
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
with borradas as (
  delete from public.comment_altas
  where id = 'e0000000-0000-0000-0000-000000000001' returning 1)
select set_config('test.n', (select count(*) from borradas)::text, true);
reset role;
select is(current_setting('test.n')::int, 0, '73. Nadie borra el comentario de otro en un evento ajeno');

-- 74. Bob, dueño del evento, sí: es su muro
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
with borradas as (
  delete from public.comment_altas
  where id = 'e0000000-0000-0000-0000-000000000001' returning 1)
select set_config('test.n', (select count(*) from borradas)::text, true);
reset role;
select is(current_setting('test.n')::int, 1, '74. El dueño del evento puede borrar un comentario ajeno del suyo');

-- ---------------------------------------------------------------------
-- 75-78. La notificación de un comentario sabe en qué evento fue
--
-- Hace falta para poder llevar al hilo: el que no es dueño del evento tiene
-- la conversación en el muro de otro, no en su biblioteca. Tener el uuid no
-- autoriza a nada —la pantalla del hilo lo vuelve a preguntar a las vistas
-- del feed—, así que esto no cambia quién ve qué; lo que se comprueba aquí es
-- que el dato se guarda bien y que no deja basura al borrarse el evento.
-- ---------------------------------------------------------------------

-- 75. El aviso del dueño apunta al alta donde se comentó (la de Alice, 67)
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select alta_id::text from public.notifications
  where kind = 'comment_alta'
    and user_id = '00000000-0000-0000-0000-00000000000b'
    and actor_id = '00000000-0000-0000-0000-00000000000a'), 'nada'), true); end $$;
reset role;
select is(current_setting('test.s'), 'b0000000-0000-0000-0000-000000000005',
  '75. El aviso de un comentario guarda el alta en la que fue');

-- 76. En una lectura se guarda la lectura, y el hueco del alta queda vacío
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
insert into public.comment_lecturas (id, event_id, author_id, body)
values ('e0000000-0000-0000-0000-000000000002',
        'c0000000-0000-0000-0000-000000000004',
        '00000000-0000-0000-0000-00000000000a', 'Me lo apunto');
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select lectura_id::text || ' / ' || coalesce(alta_id::text, 'sin alta')
  from public.notifications
  where kind = 'comment_lectura'
    and user_id = '00000000-0000-0000-0000-00000000000b'
    and actor_id = '00000000-0000-0000-0000-00000000000a'), 'nada'), true); end $$;
reset role;
select is(current_setting('test.s'), 'c0000000-0000-0000-0000-000000000004 / sin alta',
  '76. En una lectura se guarda la lectura y el alta queda vacía');

-- 77. Quien ya había comentado recibe el aviso apuntando al MISMO hilo, que es
-- el caso que no llevaba a ninguna parte: Carol comenta donde Alice ya estaba,
-- y Alice, que no es contacto de Carol ni tiene ese libro, tiene que poder
-- llegar a la conversación.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
insert into public.comment_lecturas (event_id, author_id, body)
values ('c0000000-0000-0000-0000-000000000004',
        '00000000-0000-0000-0000-00000000000c', 'Yo tambien');
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select lectura_id::text from public.notifications
  where kind = 'comment_lectura'
    and user_id = '00000000-0000-0000-0000-00000000000a'
    and actor_id = '00000000-0000-0000-0000-00000000000c'), 'nada'), true); end $$;
reset role;
select is(current_setting('test.s'), 'c0000000-0000-0000-0000-000000000004',
  '77. Quien ya había comentado recibe el aviso con el hilo donde fue');

-- 78. Borrado el evento, el aviso sobrevive y solo pierde el enlace. Es la
-- razón por la que la tabla nació sin esta columna: una notificación apuntando
-- a nada no sirve. `on delete set null` lo resuelve sin borrar el aviso.
-- DESTRUCTIVO: se lleva por delante el alta de Bob y su lectura en cascada.
-- Va el último a propósito; lo que se añada después necesitará sus propios datos.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
delete from public.user_books where id = 'b0000000-0000-0000-0000-000000000005';
do $$ begin perform set_config('test.s', coalesce((select count(*)::text || ' avisos, enlace: ' ||
    coalesce(max(alta_id::text), 'vacio')
  from public.notifications
  where kind = 'comment_alta'
    and user_id = '00000000-0000-0000-0000-00000000000b'
    and actor_id = '00000000-0000-0000-0000-00000000000a'), 'nada'), true); end $$;
reset role;
select is(current_setting('test.s'), '1 avisos, enlace: vacio',
  '78. Borrado el evento, el aviso sigue ahí y solo pierde el enlace');

-- ---------------------------------------------------------------------
-- 79-82. La tarjeta de presentación de un perfil
--
-- Los nombres enlazan a un perfil desde media app, y el de alguien que no es
-- contacto tuyo se quedaba casi vacío: `profiles_select` tapa su bio. La
-- función la devuelve, acotada y con el bloqueo por delante, como ya se hace
-- con los nombres de quien reacciona (§4.13) y de quien comenta (§4.16).
-- ---------------------------------------------------------------------

-- Carol no es contacto de Alice (lo fija el caso 69) y su perfil no es
-- público, que es justo la combinación en la que antes no se veía nada.
update public.profiles
   set bio = 'Leo de noche', profile_visibility = 'contacts'
 where id = '00000000-0000-0000-0000-00000000000c';

-- 79. Alice lee la presentación de Carol aunque no sean contactos
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select bio from public.tarjetas_de_perfil(
  array['00000000-0000-0000-0000-00000000000c']::uuid[])), 'nada'), true); end $$;
reset role;
select is(current_setting('test.s'), 'Leo de noche',
  '79. La tarjeta enseña la bio de quien no es contacto tuyo');

-- 80. Y la RLS de profiles sigue intacta: la función es la única puerta, no se
-- ha aflojado la política para conseguirlo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.profiles
  where id = '00000000-0000-0000-0000-00000000000c')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '80. Por la vía normal Alice sigue sin poder leer el perfil de Carol');

-- 81. Un bloqueo lo tapa, y en un lote se cae solo esa fila (Alice bloqueó a
-- Dave en el caso de más arriba).
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select string_agg(username, ',' order by username)
  from public.tarjetas_de_perfil(array[
    '00000000-0000-0000-0000-00000000000c',
    '00000000-0000-0000-0000-00000000000d']::uuid[])), ''), true); end $$;
reset role;
select is(current_setting('test.s'), 'carol',
  '81. En un lote, el bloqueado no sale y los demás sí');

-- 82. Sin sesión no devuelve nada: esto no es un directorio público.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.tarjetas_de_perfil(
  array['00000000-0000-0000-0000-00000000000c']::uuid[]))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '82. Sin sesión, la tarjeta no devuelve nada');

-- ---------------------------------------------------------------------
-- 83-86. Lo que es para contactos se comparte; lo privado no (16-12-2026).
-- El toggle de visibilidad decide también shared_to_feed, en un trigger, para
-- que ningún camino de escritura se lo salte. No es una política nueva: la
-- matriz de permisos de arriba no se mueve, esto es difusión, no permiso.
-- ---------------------------------------------------------------------

insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000009', 'Libro del toggle');

-- 83. Un libro para contactos nace compartido, sin que nadie lo confirme.
-- Nace 'to_read' y no 'read' como hasta el 18-12-2026: un alta que entra ya
-- leida es redundante y no se publica (casos 93-97), asi que con 'read' este
-- caso probaria la regla nueva en vez de la suya.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000090', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000009', 'to_read', 'owned', 'contacts');
select is((select shared_to_feed from public.user_books
  where id = 'b0000000-0000-0000-0000-000000000090'), true,
  '83. Un libro para contactos nace con shared_to_feed = true');

-- 84. Y uno privado nace sin compartir.
update public.user_books set visibility = 'private'
  where id = 'b0000000-0000-0000-0000-000000000090';
select is((select shared_to_feed from public.user_books
  where id = 'b0000000-0000-0000-0000-000000000090'), false,
  '84. Pasarlo a privado lo deja con shared_to_feed = false');

-- 85. Lo mismo en una lectura: hereda la del libro (aquí ya privado) y por
-- tanto tampoco se comparte, aunque no se diga nada.
insert into public.reading_sessions (id, user_book_id, user_id, outcome, visibility) values
  ('c0000000-0000-0000-0000-000000000090', 'b0000000-0000-0000-0000-000000000090',
   '00000000-0000-0000-0000-00000000000a', 'finished', null);
select is((select shared_to_feed from public.reading_sessions
  where id = 'c0000000-0000-0000-0000-000000000090'), false,
  '85. Una lectura que hereda visibilidad privada nace sin compartir');

-- 86. El caso que de verdad importa: volver privado un libro que estaba
-- compartido despublica también sus lecturas, en cascada y sin tocar la app.
update public.user_books set visibility = 'contacts'
  where id = 'b0000000-0000-0000-0000-000000000002';
update public.reading_sessions set visibility = 'contacts'
  where id = 'c0000000-0000-0000-0000-000000000002';
update public.user_books set visibility = 'private'
  where id = 'b0000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.reading_sessions
  where user_book_id = 'b0000000-0000-0000-0000-000000000002' and shared_to_feed), 0,
  '86. Volver privado el libro despublica sus lecturas en cascada');

-- ------------------------------------------------- bloqueados y reportados
-- Las dos funciones de 20261227000000. Alice bloqueó a Dave en el caso 12 y
-- ese bloqueo sigue puesto. Lo que se prueba aquí es que puede VERLO, que es
-- lo que faltaba para poder deshacerlo, y que eso no ha aflojado nada.
insert into public.reports (id, reporter_id, target_user_id, reason) values
  ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-00000000000c', 'Mensajes molestos');

-- 87. Alice ve a quien ha bloqueado, con su nombre: hasta ahora `can_view`
-- tapaba su perfil y el bloqueo no se podía deshacer desde la app.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', (select coalesce(string_agg(username, ','), '') from public.mis_bloqueados())::text, true); end $$;
reset role;
select is(current_setting('test.s'), 'dave', '87. Alice ve a Dave en sus bloqueados, con su nombre');

-- 88. Y nadie más los ve: los bloqueos de Alice no son de Bob.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.mis_bloqueados())::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '88. Bob no ve los bloqueados de Alice');

-- 89. La política de `profiles` NO se ha aflojado para conseguir lo del 87:
-- por la vía normal, Alice sigue sin poder leer el perfil de Dave.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.profiles where id = '00000000-0000-0000-0000-00000000000d')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '89. Por la vía normal el perfil del bloqueado sigue tapado');

-- 90. Alice ve el reporte que mandó ella, con el motivo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', (select coalesce(string_agg(username || ': ' || reason, ','), '') from public.mis_reportes())::text, true); end $$;
reset role;
select is(current_setting('test.s'), 'carol: Mensajes molestos',
  '90. Alice ve su propio reporte, con el motivo');

-- 91. Pero no los ajenos, que es lo que protegía el comentario de
-- 20261212020000_reports.sql y sigue en pie: Bob no sabe que existe.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.mis_reportes())::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '91. Bob no ve los reportes de Alice');

-- 92. Y la tabla `reports` sigue sin política de SELECT: ni siquiera Alice
-- puede leer por la vía normal el reporte que acaba de ver por la función.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.reports)::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '92. La tabla reports sigue devolviendo 0 filas por la vía normal');

-- ---------------------------------------------------------------------
-- 93-97. El alta de un libro que entra ya leido no se publica (18-12-2026).
-- Un solo hecho escrito en dos tablas sacaba DOS tarjetas seguidas de la
-- misma obra en el feed. Se marca al nacer y lo lee la misma regla que ya
-- decidia shared_to_feed: sigue habiendo un solo dueno de esa columna.
-- Esto es DIFUSION, no permiso: ninguna politica cambia.
-- ---------------------------------------------------------------------

insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000010', 'Libro que entra leido'),
  ('10000000-0000-0000-0000-000000000011', 'Libro que entra pendiente');

-- 93. El alta nace marcada y sin compartir, aunque sea para contactos.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000093', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000010', 'read', 'owned', 'contacts');
select is((select alta_redundante and not shared_to_feed from public.user_books
  where id = 'b0000000-0000-0000-0000-000000000093'), true,
  '93. Un alta que entra ya leida nace marcada y sin compartir');

-- 94. Y su lectura si se comparte: el hecho se cuenta una vez, no ninguna.
insert into public.reading_sessions (id, user_book_id, user_id, finished_on, outcome, rating, visibility) values
  ('c0000000-0000-0000-0000-000000000093', 'b0000000-0000-0000-0000-000000000093',
   '00000000-0000-0000-0000-00000000000a', '2026-06-01', 'finished', 4, 'contacts');
select is((select shared_to_feed from public.reading_sessions
  where id = 'c0000000-0000-0000-0000-000000000093'), true,
  '94. La lectura de ese libro si se comparte');

-- 95. EL CASO QUE DE VERDAD IMPORTA: tocar el toggle de visibilidad no
-- resucita el alta duplicada. Sin la marca, el trigger de compartir volveria
-- a poner shared_to_feed = true al salir de privado, y la tarjeta reaparecia
-- en el feed de los contactos por haber cambiado quien lo ve.
update public.user_books set visibility = 'private'
  where id = 'b0000000-0000-0000-0000-000000000093';
update public.user_books set visibility = 'contacts'
  where id = 'b0000000-0000-0000-0000-000000000093';
select is((select shared_to_feed from public.user_books
  where id = 'b0000000-0000-0000-0000-000000000093'), false,
  '95. El toggle de visibilidad no resucita el alta redundante');

-- 96. Y no es retroactivo: lo que entro como pendiente sigue publicado
-- aunque se lea despues. Son dos hechos en dos momentos.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000096', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000011', 'to_read', 'owned', 'contacts');
insert into public.reading_sessions (id, user_book_id, user_id, finished_on, outcome, visibility) values
  ('c0000000-0000-0000-0000-000000000096', 'b0000000-0000-0000-0000-000000000096',
   '00000000-0000-0000-0000-00000000000a', '2026-06-02', 'finished', 'contacts');
select is((select not alta_redundante and shared_to_feed from public.user_books
  where id = 'b0000000-0000-0000-0000-000000000096'), true,
  '96. Leer despues un libro que entro pendiente no despublica su alta');

-- 97. La marca es inmutable: no se puede encender ni apagar a mano, porque
-- cuenta COMO entro el libro y eso ya no cambia.
update public.user_books set alta_redundante = false
  where id = 'b0000000-0000-0000-0000-000000000093';
select is((select alta_redundante from public.user_books
  where id = 'b0000000-0000-0000-0000-000000000093'), true,
  '97. La marca no se puede cambiar con un update');

-- ---------------------------------------------------------------------
-- 98-102. Libros de la semana (18-12-2026).
-- Un recuento global: lo unico de Libralia que no habla de ti ni de tu
-- circulo. No se puede hacer con el cliente del usuario porque RLS solo le
-- deja ver lo suyo y lo de sus contactos, asi que va en una funcion
-- security definer SIN PARAMETROS y sin identidades en la salida. Es un
-- RECUENTO, no un permiso: ninguna politica cambia.
-- ---------------------------------------------------------------------

insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000020', 'Leido por dos'),
  ('10000000-0000-0000-0000-000000000021', 'Leido en privado'),
  ('10000000-0000-0000-0000-000000000022', 'Leido esta semana');

-- Un momento dentro de la semana natural ANTERIOR, en hora de Madrid: el
-- viernes pasado. La funcion cuenta por created_at (la fecha de fin es
-- opcional desde el 14-12-2026 y la mayoria de lecturas no la tienen).
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000098', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000020', 'read', 'owned', 'contacts'),
  ('b0000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-00000000000b',
   '10000000-0000-0000-0000-000000000020', 'read', 'owned', 'contacts'),
  ('b0000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-00000000000c',
   '10000000-0000-0000-0000-000000000021', 'read', 'owned', 'private'),
  ('b0000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000000d',
   '10000000-0000-0000-0000-000000000022', 'read', 'owned', 'contacts');

insert into public.reading_sessions (id, user_book_id, user_id, outcome, visibility, created_at) values
  ('c0000000-0000-0000-0000-000000000098', 'b0000000-0000-0000-0000-000000000098',
   '00000000-0000-0000-0000-00000000000a', 'finished', 'contacts',
   (date_trunc('week', (now() at time zone 'Europe/Madrid')) at time zone 'Europe/Madrid') - interval '3 days'),
  ('c0000000-0000-0000-0000-000000000099', 'b0000000-0000-0000-0000-000000000099',
   '00000000-0000-0000-0000-00000000000b', 'finished', 'contacts',
   (date_trunc('week', (now() at time zone 'Europe/Madrid')) at time zone 'Europe/Madrid') - interval '3 days');

-- 98. Dos personas distintas la semana pasada: el recuento dice 2.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select lecturas from public.libros_de_la_semana()
  where work_id = '10000000-0000-0000-0000-000000000020')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2,
  '98. Libros de la semana cuenta las lecturas terminadas de la semana anterior');

-- 99. Lo privado NO alimenta el numero publico, aunque sea anonimo. Misma
-- vara que el feed (CLAUDE.md 4.5): visibility <> private.
insert into public.reading_sessions (id, user_book_id, user_id, outcome, visibility, created_at) values
  ('c0000000-0000-0000-0000-000000000100', 'b0000000-0000-0000-0000-000000000100',
   '00000000-0000-0000-0000-00000000000c', 'finished', 'private',
   (date_trunc('week', (now() at time zone 'Europe/Madrid')) at time zone 'Europe/Madrid') - interval '3 days');
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.libros_de_la_semana()
  where work_id = '10000000-0000-0000-0000-000000000021')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '99. Una lectura privada no entra en Libros de la semana');

-- 100. Lo de ESTA semana tampoco: se ensena la semana cerrada, no la viva.
insert into public.reading_sessions (id, user_book_id, user_id, outcome, visibility) values
  ('c0000000-0000-0000-0000-000000000101', 'b0000000-0000-0000-0000-000000000101',
   '00000000-0000-0000-0000-00000000000d', 'finished', 'contacts');
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.libros_de_la_semana()
  where work_id = '10000000-0000-0000-0000-000000000022')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '100. Una lectura de la semana en curso todavia no cuenta');

-- 101. Una relectura es otra fila, pero la misma persona: sigue contando 1.
insert into public.reading_sessions (id, user_book_id, user_id, outcome, visibility, created_at) values
  ('c0000000-0000-0000-0000-000000000102', 'b0000000-0000-0000-0000-000000000098',
   '00000000-0000-0000-0000-00000000000a', 'finished', 'contacts',
   (date_trunc('week', (now() at time zone 'Europe/Madrid')) at time zone 'Europe/Madrid') - interval '2 days');
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select lecturas from public.libros_de_la_semana()
  where work_id = '10000000-0000-0000-0000-000000000020')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2,
  '101. Una relectura no infla el recuento: cuenta la persona, no la fila');

-- 102. Y no se sirve sin sesion: anon no puede ni ejecutarla.
-- La firma lleva `int` desde el 02-01-2027: la funcion se borro y se recreo
-- con `p_limite` (de 5 a 10 por defecto). `create or replace` no valia, porque
-- anadir un parametro con default deja DOS funciones vivas y la llamada sin
-- argumentos pasa a ser ambigua.
select is(has_function_privilege('anon', 'public.libros_de_la_semana(int)', 'execute'), false,
  '102. anon no puede ejecutar libros_de_la_semana()');

-- ---------------------------------------------------------------------
-- 103-106. Desbloquear devuelve el contacto (19-12-2026).
-- Con un par nuevo, Eva y Fran, porque el bloqueo de Alice sobre Dave tiene
-- que seguir puesto para el resto de la suite.
-- ---------------------------------------------------------------------

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000021', 'eva@test.local',  '{"username":"eva"}'),
  ('00000000-0000-0000-0000-000000000022', 'fran@test.local', '{"username":"fran"}');

insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000030', 'Libro de Eva');

insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-000000000021',
   '10000000-0000-0000-0000-000000000030', 'read', 'owned', 'contacts');

insert into public.follows (follower_id, followee_id, status) values
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021', 'accepted'),
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000022', 'accepted');

-- Eva bloquea a Fran.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000021","role":"authenticated"}', true); end $$;
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000022');
reset role;

-- 103. El seguimiento sigue, pero Fran no ve nada: lo tapa can_view.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000022","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-000000000021')::text, true); end $$;
reset role;
select is(
  (select count(*)::int from public.follows
     where follower_id = '00000000-0000-0000-0000-000000000022'
       and followee_id = '00000000-0000-0000-0000-000000000021'
       and status = 'accepted') = 1
  and current_setting('test.n')::int = 0,
  true,
  '103. Con el bloqueo puesto el seguimiento sigue, pero el bloqueado no ve nada');

-- 104. Eva desbloquea: el seguimiento estaba ahi y vuelve a funcionar solo.
delete from public.blocks
 where blocker_id = '00000000-0000-0000-0000-000000000021'
   and blocked_id = '00000000-0000-0000-0000-000000000022';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000022","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-000000000021')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1,
  '104. Desbloquear devuelve el seguimiento sin volver a pedirlo');

-- 105. "A MENOS QUE EL TAMBIEN TE HAYA BLOQUEADO". Se bloquean los dos y
-- solo Eva deshace el suyo: el de Fran sigue, y can_view mira los dos
-- sentidos, asi que Fran sigue sin ver nada. No hace falta escribir esta
-- regla en ningun sitio: sale sola de is_blocked_between.
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000022'),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000021');
delete from public.blocks
 where blocker_id = '00000000-0000-0000-0000-000000000021'
   and blocked_id = '00000000-0000-0000-0000-000000000022';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000022","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-000000000021')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '105. Quitar tu bloqueo no basta si el otro sigue bloqueandote');

-- 106. Cuando cae el segundo bloqueo, el seguimiento vuelve a funcionar.
delete from public.blocks
 where blocker_id = '00000000-0000-0000-0000-000000000022'
   and blocked_id = '00000000-0000-0000-0000-000000000021';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000022","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books where user_id = '00000000-0000-0000-0000-000000000021')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1,
  '106. Con los dos bloqueos deshechos, el seguimiento sigue en pie');


-- ---------------------------------------------------------------------
-- 107-110. Respuestas a los comentarios (20-12-2026).
--
-- NO HAY POLITICA NUEVA, y eso es justo lo que se comprueba en el 107:
-- responder a alguien con quien no tienes ningun vinculo YA estaba permitido
-- desde el 15-12-2026, porque comment_altas_insert solo mira el evento y
-- nunca a los demas comentaristas (CLAUDE.md 4.16). Lo unico que anade esta
-- migracion es a que comentario se refiere cada uno, y los limites de eso:
-- un solo nivel y el padre del mismo evento, los dos en la base.
--
-- ESCENARIO PROPIO, y no es por comodidad: el alta de Bob que usaban los
-- casos 67-74 la BORRA el caso 78, a proposito, para probar el
-- "on delete set null" de la notificacion. Reusarla aqui daba 42501 al
-- comentar, porque el evento ya no existe.
--
-- Iris publica. Jon y Kira la siguen, pero NO se siguen entre ellos: esa es
-- la situacion que importa, la de responderle a un desconocido.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000025', 'iris@test.local', '{"username":"iris"}'),
  ('00000000-0000-0000-0000-000000000026', 'jon@test.local',  '{"username":"jon"}'),
  ('00000000-0000-0000-0000-000000000027', 'kira@test.local', '{"username":"kira"}');

insert into public.follows (follower_id, followee_id, status) values
  ('00000000-0000-0000-0000-000000000026', '00000000-0000-0000-0000-000000000025', 'accepted'),
  ('00000000-0000-0000-0000-000000000025', '00000000-0000-0000-0000-000000000026', 'accepted'),
  ('00000000-0000-0000-0000-000000000027', '00000000-0000-0000-0000-000000000025', 'accepted'),
  ('00000000-0000-0000-0000-000000000025', '00000000-0000-0000-0000-000000000027', 'accepted');

insert into public.works (id, original_title) values
  ('10000000-0000-0000-0000-000000000040', 'Libro de Iris'),
  ('10000000-0000-0000-0000-000000000041', 'Otro libro de Iris');

-- `to_read` y no `read`: un alta que entra ya leida nace sin compartir
-- (4.18, caso 93) y entonces no estaria en el feed de nadie.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000107', '00000000-0000-0000-0000-000000000025',
   '10000000-0000-0000-0000-000000000040', 'to_read', 'owned', 'contacts'),
  ('b0000000-0000-0000-0000-000000000109', '00000000-0000-0000-0000-000000000025',
   '10000000-0000-0000-0000-000000000041', 'to_read', 'owned', 'contacts');

-- Jon comenta el evento de Iris, que ve en su feed.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000026","role":"authenticated"}', true); end $$;
insert into public.comment_altas (id, event_id, author_id, body)
values ('e0000000-0000-0000-0000-000000000107',
        'b0000000-0000-0000-0000-000000000107',
        '00000000-0000-0000-0000-000000000026', 'Yo lo lei el ano pasado');
reset role;

-- 107. Kira responde a Jon. Kira es contacto de Iris, NO de Jon: no se
-- conocen de nada. Lo permite la regla de siempre: ve el evento, escribe.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000027","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.comment_altas (id, event_id, author_id, body, parent_id)
    values ('e0000000-0000-0000-0000-000000000108',
            'b0000000-0000-0000-0000-000000000107',
            '00000000-0000-0000-0000-000000000027', 'A mi me encanto',
            'e0000000-0000-0000-0000-000000000107');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'none',
  '107. Se puede responder al comentario de un desconocido en un evento que ves');

-- 108. Pero no se anida mas de un nivel: responder a una respuesta se
-- rechaza en la base, no en el formulario. La interfaz manda siempre el id
-- del padre de primer nivel; esto es lo que lo sujeta.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000026","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.comment_altas (event_id, author_id, body, parent_id)
    values ('b0000000-0000-0000-0000-000000000107',
            '00000000-0000-0000-0000-000000000026', 'Tercer nivel',
            'e0000000-0000-0000-0000-000000000108');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'P0001', '108. Las respuestas no se anidan: un solo nivel');

-- 109. Y el padre tiene que ser del MISMO evento. Sin esto se podria colgar
-- una respuesta de un comentario de otro evento y colarla en una
-- conversacion que su autor no eligio.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000026","role":"authenticated"}', true); end $$;
insert into public.comment_altas (id, event_id, author_id, body)
values ('e0000000-0000-0000-0000-000000000109',
        'b0000000-0000-0000-0000-000000000109',
        '00000000-0000-0000-0000-000000000026', 'Comentario en el otro libro');
do $$ begin
  begin
    insert into public.comment_altas (event_id, author_id, body, parent_id)
    values ('b0000000-0000-0000-0000-000000000107',
            '00000000-0000-0000-0000-000000000026', 'Padre de otro evento',
            'e0000000-0000-0000-0000-000000000109');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'P0001',
  '109. No se puede responder a un comentario de otro evento');

-- 110. Borrar el padre se lleva sus respuestas: una respuesta sin pregunta no
-- se puede leer. Lo hace la clave ajena, asi que vale para las dos vias de
-- borrado (el autor y el dueno del evento).
delete from public.comment_altas where id = 'e0000000-0000-0000-0000-000000000107';
select is(
  (select count(*)::int from public.comment_altas
    where id = 'e0000000-0000-0000-0000-000000000108'), 0,
  '110. Borrar un comentario se lleva sus respuestas');

-- ---------------------------------------------------------------------
-- 111-124. Mensajes directos (20-12-2026).
--
-- SOLO ENTRE CONTACTOS ACEPTADOS. Lo que se comprueba aqui, por este orden:
-- quien abre una conversacion, quien escribe, quien lee, que pasa al dejar
-- de seguirse (se lee, no se escribe), que pasa con un bloqueo (tapa en
-- los dos sentidos y desbloquear devuelve), que no se edita y que cada uno
-- borra lo suyo.
--
-- Gina y Hugo son nuevos para no arrastrar el estado de bloqueos de los
-- casos anteriores. Carol hace de tercera.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000023', 'gina@test.local', '{"username":"gina"}'),
  ('00000000-0000-0000-0000-000000000024', 'hugo@test.local', '{"username":"hugo"}');

-- SEGUIMIENTO MUTUO, que es lo que los mensajes exigen desde el 31-12-2026
-- (§4.20): con una sola direccion no se podria escribir. Abrir el perfil no
-- abre la bandeja.
insert into public.follows (follower_id, followee_id, status) values
  ('00000000-0000-0000-0000-000000000023', '00000000-0000-0000-0000-000000000024', 'accepted'),
  ('00000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-000000000023', 'accepted');

-- 111. Gina abre la conversacion con Hugo, al que sigue y que la sigue.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.conversations (id, user_a, user_b)
    values ('d0000000-0000-0000-0000-000000000001',
            '00000000-0000-0000-0000-000000000023', '00000000-0000-0000-0000-000000000024');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'none', '111. Dos personas que se siguen pueden abrir una conversacion');

-- 112. Carol no sigue a Gina ni Gina a ella: no puede abrir ninguna.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.conversations (user_a, user_b)
    values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000023');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '112. Quien no se sigue con alguien no puede abrir una conversacion');

-- 113. Los dos escriben y los dos leen.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}', true); end $$;
insert into public.messages (id, conversation_id, sender_id, body) values
  ('f0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000023', 'Hola Hugo');
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
insert into public.messages (id, conversation_id, sender_id, body) values
  ('f0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000024', 'Hola Gina');
do $$ begin perform set_config('test.n', (select count(*) from public.messages
  where conversation_id = 'd0000000-0000-0000-0000-000000000001')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '113. Los dos escriben y los dos leen la conversacion');

-- 114. Carol no ve nada de una conversacion ajena.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', ((select count(*) from public.messages)
  + (select count(*) from public.conversations))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '114. Un tercero no ve la conversacion ajena');

-- 115. Ni puede escribir en ella.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.messages (conversation_id, sender_id, body)
    values ('d0000000-0000-0000-0000-000000000001',
            '00000000-0000-0000-0000-00000000000c', 'Me cuelo');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '115. Un tercero no puede escribir en una conversacion ajena');

-- 116. El mensaje avisa al destinatario, y a uno solo: el indice parcial
-- sin obra agrupa por (destinatario, remitente, tipo).
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.notifications
  where kind = 'mensaje'
    and user_id = '00000000-0000-0000-0000-000000000024'
    and actor_id = '00000000-0000-0000-0000-000000000023')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '116. Un mensaje avisa al destinatario, y solo una vez');

-- 117. Marcar leida toca los mensajes del otro y deja los propios sin leer:
-- asi el remitente sabe si lo han visto.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
do $$ begin perform public.marcar_conversacion_leida('d0000000-0000-0000-0000-000000000001'); end $$;
reset role;
select is(
  (select (read_at is not null)::text from public.messages where id = 'f0000000-0000-0000-0000-000000000001')
  || '/' ||
  (select (read_at is null)::text from public.messages where id = 'f0000000-0000-0000-0000-000000000002'),
  'true/true',
  '117. Marcar leida solo toca los mensajes del otro');

-- 118. Un mensaje NO se edita: no hay politica de update ni permiso de
-- update sobre la tabla. Se borra y se vuelve a escribir (4.16).
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    update public.messages set body = 'Yo no dije eso'
     where id = 'f0000000-0000-0000-0000-000000000001';
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '118. Un mensaje no se puede editar');

-- 119. Hugo no borra el mensaje de Gina: aqui no hay dueno del muro que
-- modere, una conversacion es de los dos.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
with borradas as (
  delete from public.messages where id = 'f0000000-0000-0000-0000-000000000001' returning 1)
select set_config('test.n', (select count(*) from borradas)::text, true);
reset role;
select is(current_setting('test.n')::int, 0, '119. Nadie borra el mensaje del otro');

-- 120. Pero si el suyo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
with borradas as (
  delete from public.messages where id = 'f0000000-0000-0000-0000-000000000002' returning 1)
select set_config('test.n', (select count(*) from borradas)::text, true);
reset role;
select is(current_setting('test.n')::int, 1, '120. Cada uno borra sus propios mensajes');

-- 121. DEJAR DE SEGUIRSE NO BORRA EL HISTORIAL: se sigue leyendo.
-- Borrarlo seria el mismo error destructivo que corrigio 4.7 el 19-12-2026.
delete from public.follows
 where (follower_id = '00000000-0000-0000-0000-000000000023'
        and followee_id = '00000000-0000-0000-0000-000000000024')
    or (follower_id = '00000000-0000-0000-0000-000000000024'
        and followee_id = '00000000-0000-0000-0000-000000000023');
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.messages
  where conversation_id = 'd0000000-0000-0000-0000-000000000001')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '121. Dejar de seguirse no borra el historial');

-- 122. Pero ya no se escribe.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000024","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.messages (conversation_id, sender_id, body)
    values ('d0000000-0000-0000-0000-000000000001',
            '00000000-0000-0000-0000-000000000024', 'Una ultima cosa');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501',
  '122. Sin seguirse ya no se puede escribir, aunque se lea lo de antes');

-- 123. Un bloqueo tapa la conversacion ENTERA, en los dos sentidos: la tapa
-- tambien para quien bloquea. Patron de 4.7: tapado, no borrado.
insert into public.follows (follower_id, followee_id, status) values
  ('00000000-0000-0000-0000-000000000023', '00000000-0000-0000-0000-000000000024', 'accepted'),
  ('00000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-000000000023', 'accepted');
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-000000000024', '00000000-0000-0000-0000-000000000023');
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', ((select count(*) from public.messages)
  + (select count(*) from public.conversations))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '123. Un bloqueo tapa la conversacion en los dos sentidos');

-- 124. Y desbloquear la devuelve entera, con su historial.
delete from public.blocks
 where blocker_id = '00000000-0000-0000-0000-000000000024'
   and blocked_id = '00000000-0000-0000-0000-000000000023';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', ((select count(*) from public.messages)
  + (select count(*) from public.conversations))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 2, '124. Desbloquear devuelve la conversacion con su historial');

-- 125-128: prueba de aceptacion de los terminos (20-12-2026).
-- Lo que de verdad importa aqui es 126-128: una fecha que el propio usuario
-- puede reescribir no prueba nada, y una columna con default habria
-- rellenado las cuentas de la beta con una aceptacion que nunca ocurrio.

-- 125. Un perfil nuevo nace sellado, sin que la app escriba nada.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000028', 'terminos@test.local');
select isnt(
  (select terms_accepted_at from public.profiles where id = '00000000-0000-0000-0000-000000000028'),
  null,
  '125. Un perfil nuevo nace con la fecha de aceptacion puesta');

-- 126. Y con la version vigente, que pone la base y no quien se registra.
select is(
  (select terms_version from public.profiles where id = '00000000-0000-0000-0000-000000000028'),
  '2026-12-20',
  '126. El perfil nuevo guarda la version vigente de los terminos');

-- 127. El usuario NO puede falsear su propia aceptacion, aunque
-- profiles_update le deje escribir su perfil: el trigger repone el valor.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000028","role":"authenticated"}', true); end $$;
update public.profiles
   set terms_version = 'version-inventada', terms_accepted_at = '2000-01-01'
 where id = '00000000-0000-0000-0000-000000000028';
reset role;
select is(
  (select terms_version from public.profiles where id = '00000000-0000-0000-0000-000000000028'),
  '2026-12-20',
  '127. El usuario no puede cambiar la version que acepto');

-- 128. La columna NO tiene default, que es lo que garantiza que el
-- `add column` no relleno hacia atras las cuentas que ya existian: nadie
-- de la beta acepto unos terminos que hasta ese dia no existian.
select is(
  (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name = 'terms_accepted_at'),
  null,
  '128. terms_accepted_at no tiene default: no se relleno hacia atras');

-- ------------------------------------- buscar por una PARTE del titulo
-- Google guarda el titulo entero, con subtitulo y coleccion, y
-- `similarity` normaliza por la longitud de las dos cadenas: comparar
-- "Maldita Roma" (12 caracteres) con el titulo de 74 daba 0,236, por debajo
-- del umbral de 0,3, asi que el libro que tenias en tu biblioteca NO salia
-- en el buscador y la app te ofrecia anadirlo otra vez. Paso en la beta.
-- Lo arregla 20261231030000 anadiendo `strict_word_similarity`.

-- 129. Buscar una parte del titulo encuentra la obra.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n',
  (select count(*) from public.search_works('Maldita Roma', 20) s
    where s.id = '10000000-0000-0000-0000-000000000050')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1,
  '129. El buscador encuentra un libro por una parte de su titulo largo');

-- 130. Y NO se pierde lo que ya hacia. La MISMA busqueda tiene que seguir
-- devolviendo "Maldito Karma", que entra solo por parecido global
-- (similarity 0,35 > 0,3; strict_word_similarity 0,40 < 0,5). Es el candado
-- contra cambiar `similarity` por `strict_word_similarity` en vez de sumarlo:
-- si alguien lo hace, se pierde la tolerancia a erratas y salta esta.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n',
  (select count(*) from public.search_works('Maldita Roma', 20) s
    where s.id = '10000000-0000-0000-0000-000000000051')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1,
  '130. El buscador sigue encontrando por parecido global (no se perdio similarity)');

-- 131. La rama nueva NO se salta el filtro que esconde las altas manuales
-- sin verificar: Carol no encuentra la de Alice ni buscando una parte de su
-- titulo. Es el caso 36 por la puerta nueva.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n',
  (select count(*) from public.search_works('Cuaderno secreto', 20) s
    where s.id = '10000000-0000-0000-0000-000000000052')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '131. Buscar por una parte del titulo no destapa un alta manual sin verificar');

-- 132. Entre dos titulos que puntuan IGUAL gana el mas corto, que es la
-- coincidencia mas ajustada. Lo pide 20261231040000: al sumar
-- `strict_word_similarity`, "Maldita Roma" y "Maldita Roma (Serie Julio
-- Cesar 2): ..." pasaron a empatar a 1,0, y con un empate el orden que
-- devuelve PostgreSQL es arbitrario. En la beta eso se vio buscando
-- "Patria", y tumbo smoke33, smoke34 y smoke39, que eligen el primer
-- resultado y a partir de ahi comprueban avisos.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.t',
  (select s.id::text from public.search_works('Maldita Roma', 20) s limit 1), true); end $$;
reset role;
select is(current_setting('test.t'), '10000000-0000-0000-0000-000000000053',
  '132. Con el mismo score sale primero el titulo mas corto');

-- ------------------------------------- cuentas de prueba (20261231050000)
-- La bateria corre contra Supabase Cloud y deja cientos de cuentas en
-- produccion. Hasta el 20-12-2026 la limpieza las distinguia por la FORMA
-- DEL NOMBRE, que es fragil por los dos lados: un script que nombre distinto
-- deja una viva, y una persona con un nombre de esa forma cae dentro. Ahora
-- la cuenta lleva la marca encima.

-- 133. Un perfil nace sin marcar. Es lo que hace que el default sea seguro:
-- nadie es de prueba hasta que alguien lo diga expresamente.
select is(
  (select is_test from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  false,
  '133. Un perfil nace sin la marca de cuenta de prueba');

-- 134. El usuario NO puede marcarse ni desmarcarse, aunque profiles_update le
-- deje escribir su perfil: una politica decide que FILAS, no que COLUMNAS
-- (§4.20), asi que el trigger repone el valor. Sin esto, cualquiera podria
-- marcarse y provocar que le borremos la cuenta, o desmarcarse para
-- sobrevivir a la limpieza, y el criterio no probaria nada.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
update public.profiles set is_test = true
 where id = '00000000-0000-0000-0000-00000000000a';
reset role;
select is(
  (select is_test from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  false,
  '134. El usuario no puede marcar su cuenta como de prueba');

-- 135. Y tampoco puede quitarsela. Se marca primero sin sesion (que es como
-- lo hace la bateria, con la clave de servicio) y se intenta borrar la marca
-- desde la aplicacion.
--
-- Hay que VACIAR request.jwt.claims antes del update administrativo, y no es
-- un detalle: `reset role` devuelve el rol, pero el claim sigue puesto del
-- caso anterior y es lo que lee auth.uid(). Sin esto el trigger creeria que
-- detras hay un usuario autenticado, repondria el valor, la cuenta no se
-- marcaria y la prueba daria rojo sin que nada estuviera roto. Con la clave
-- de servicio no hay claim ninguno, que es lo que se esta imitando aqui.
do $$ begin perform set_config('request.jwt.claims', '', true); end $$;
update public.profiles set is_test = true
 where id = '00000000-0000-0000-0000-00000000000b';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
update public.profiles set is_test = false
 where id = '00000000-0000-0000-0000-00000000000b';
reset role;
select is(
  (select is_test from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  true,
  '135. El usuario no puede quitarse la marca de cuenta de prueba');

-- ===================== NOTIFICACIONES PUSH (136-142) =====================
--
-- La tabla no tiene politicas de escritura, a proposito: se escribe por dos
-- funciones security definer que no reciben el id del usuario, igual que
-- mis_bloqueados() (§12). Lo que hay que probar es justo eso: que por la
-- puerta normal no se puede ni apuntar un aparato ajeno ni dejar sordo a
-- nadie.

-- 136. Solo ves tus propias suscripciones.
--
-- Ojo al escribir estos casos: la asercion se hace SIEMPRE despues de
-- 'reset role'. resumir.sed (§3) acumula cada asercion en una tabla temporal,
-- y el rol 'authenticated' no puede escribir en ella: dejar el rol puesto al
-- llegar al select da 'permission denied for table _res'. Es el patron que
-- sigue toda la suite desde el caso 1.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$
begin
  perform public.guardar_suscripcion_push('https://push.example/aaa', 'k1', 'a1');
  perform set_config('test.push', 'ok', true);
exception when others then
  perform set_config('test.push', sqlerrm, true);
end $$;
reset role;
select is(current_setting('test.push'), 'ok',
  '136. Puedes guardar la suscripcion de tu navegador');

-- 137. Y es tuya, no de otro: la funcion no recibe user_id, asi que no hay
-- forma de apuntarsela a nadie.
select is(
  (select user_id from public.push_subscriptions where endpoint = 'https://push.example/aaa'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  '137. La suscripcion queda a nombre de quien la guarda');

-- 138. Otro usuario no la ve.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.push_subscriptions
  where endpoint = 'https://push.example/aaa')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '138. Las suscripciones de otro no se ven');

-- 139. Y no puede borrarla aunque conozca el endpoint, que NO es un secreto:
-- si pudiera, dejaria sordo a cualquiera.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$
begin
  perform public.borrar_suscripcion_push('https://push.example/aaa');
  perform set_config('test.push', 'ok', true);
exception when others then
  perform set_config('test.push', sqlerrm, true);
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claims', '', true); end $$;
select is(current_setting('test.push'), 'ok',
  '139. Borrar la suscripcion de otro no da error...');

select is(
  (select count(*)::int from public.push_subscriptions where endpoint = 'https://push.example/aaa'),
  1,
  '140. ...pero no la borra: sigue ahi');

-- 141. No hay politica de INSERT: por la puerta normal no se escribe.
select is_empty(
  $$ select policyname from pg_policies
      where schemaname = 'public' and tablename = 'push_subscriptions'
        and cmd in ('INSERT', 'UPDATE', 'DELETE') $$,
  '141. push_subscriptions no tiene politicas de escritura');

-- 142. El trigger de push NO avisa de todo: solo de mensaje, comentario y
-- solicitud de contacto. Si alguien amplia esa lista sin pensarlo, salta.
select is(
  (select count(*)::int
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname = 'avisar_push'
      and p.prosrc like '%''mensaje'', ''comment_alta'', ''comment_lectura'', ''contact_request''%'),
  1,
  '142. La push solo suena para los cuatro tipos acordados');

-- ===========================================================================
-- Categorias revisadas a mano (27-12-2026, 20270101000000). Casos 143-146.
--
-- Esto NO es autorizacion: `genres` y `work_genres` son catalogo publico
-- (`using (true)`). Lo que se vigila aqui es el OTRO candado, el de los
-- privilegios de tabla, que es lo unico que mantiene las categorias revisadas
-- y su marca fuera del alcance de la aplicacion. En este proyecto esos
-- privilegios son explicitos uno a uno y no se heredan, asi que un `grant`
-- de mas abriria la puerta sin que ninguna politica cambiase.
-- ===========================================================================

-- 143. `service_role` SI puede borrar de work_genres: sin esto el script de
-- revision no podria sustituir una categoria mala, solo anadir encima.
select is(
  has_table_privilege('service_role', 'public.work_genres', 'DELETE'),
  true,
  '143. service_role puede borrar categorias de una obra');

-- 144. ...y `authenticated` NO. Es lo que impide que desde la aplicacion se
-- deshaga una revision hecha a mano.
select is(
  has_table_privilege('authenticated', 'public.work_genres', 'DELETE'),
  false,
  '144. authenticated no puede borrar categorias');

-- 145. `works` no tiene UPDATE para `authenticated`, y ademas no existe
-- ninguna politica de UPDATE sobre la tabla. Son los dos candados que hacen
-- innecesario el trigger de inmutabilidad que si necesitaron
-- `alta_redundante`, `terms_accepted_at` e `is_test`, que cuelgan de tablas
-- que SI tienen politica de update.
select is(
  (select has_table_privilege('authenticated', 'public.works', 'UPDATE')::text
          || ' / '
          || (select count(*)::text from pg_policies
               where schemaname = 'public' and tablename = 'works' and cmd = 'UPDATE')),
  'false / 0',
  '145. categories_reviewed_at no se puede escribir desde la aplicacion');

-- 146. La columna NO tiene default, por lo mismo que el caso 128: un
-- `add column ... default` habria rellenado las 619 obras existentes y eso
-- afirmaria que ya se revisaron una por una, que es falso.
select is(
  (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'works'
      and column_name = 'categories_reviewed_at'),
  null,
  '146. categories_reviewed_at no tiene default: no se marco hacia atras');


-- 147-148. editions.pages se rellena desde fuera, no desde la aplicacion
-- (27-12-2026, 20270102000000_paginas_editions.sql). El script de relleno
-- escribe con la clave de servicio; `authenticated` sigue sin poder tocar el
-- catalogo. Son privilegios de tabla, no autorizacion de filas: ninguna
-- politica cambia.
select is(
  has_table_privilege('service_role', 'public.editions', 'UPDATE'),
  true,
  '147. service_role puede actualizar editions (rellenar paginas)'
);

-- Las DOS puertas a la vez, que es lo que hace innecesario un trigger de
-- inmutabilidad: ni el grant ni ninguna politica de UPDATE.
select is(
  has_table_privilege('authenticated', 'public.editions', 'UPDATE')::text
    || ' / ' ||
  (select count(*) from pg_policies
     where schemaname = 'public' and tablename = 'editions' and cmd = 'UPDATE')::text,
  'false / 0',
  '148. authenticated no puede actualizar editions, ni por grant ni por politica'
);

-- 149-150. works.description (28-12-2026, 20270103000000_sinopsis.sql). La
-- sinopsis es catalogo: se lee sin sesion, como el titulo. Y se escribe solo
-- con la clave de servicio, por las mismas DOS puertas cerradas que
-- `categories_reviewed_at` (caso 145): ni grant a `authenticated` ni politica
-- de UPDATE sobre `works`. Ninguna politica cambia.
-- Sin `set local role`, a proposito: cambiar de rol en mitad de la suite
-- rompe `resumir.sed` (§3), porque anon no puede escribir en su tabla
-- temporal. Se pregunta por el privilegio, como los casos 145, 147 y 148.
select is(
  has_table_privilege('anon', 'public.works', 'SELECT'),
  true,
  '149. anon puede leer works, sinopsis incluida: es catalogo'
);

select is(
  (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'works'
      and column_name = 'description'),
  null,
  '150. works.description nace vacia: no se invento ninguna hacia atras'
);

-- 151-153. works.slug (29-12-2026, 20270104000000_slug_obras.sql). El enlace
-- legible de un libro. Es catalogo, como el titulo del que sale: se lee sin
-- sesion y NINGUNA POLITICA CAMBIA. Se escribe por trigger, y el trigger es
-- `security definer` por ser de sistema; desde la aplicacion la columna sigue
-- cerrada por las dos puertas del caso 145 (ni grant de UPDATE a
-- `authenticated` ni politica de UPDATE sobre `works`), asi que tampoco aqui
-- hace falta trigger de inmutabilidad.
select is(
  has_column_privilege('anon', 'public.works', 'slug', 'SELECT'),
  true,
  '151. anon puede leer works.slug: el enlace de un libro es publico'
);

-- El indice unico es lo que impide que dos obras compartan enlace. Sin el, la
-- desambiguacion de `private.slug_libre` seria una buena intencion.
select is(
  (select count(*)::int from pg_indexes
    where schemaname = 'public' and tablename = 'works' and indexdef ilike '%unique%(slug)%'),
  1,
  '152. works.slug tiene indice unico: dos obras no pueden compartir enlace'
);

-- Las altas manuales SIN VERIFICAR se quedan sin slug a proposito: hoy hace
-- falta conocer su uuid para llegar a su ficha (`search_works` las esconde
-- desde el 20261215000000) y un slug las volveria adivinables por el titulo.
select is(
  (select private.slug_de_titulo('Patria: (basado en la novela homonima de Fernando Aramburu)')),
  'patria',
  '153. el slug corta por el subtitulo: el titulo de Google no se arrastra entero'
);

-- 154-160. Instagram (29-12-2026, 20270105000000_instagram.sql). Traer a
-- Libbook las resenas que la gente ya escribio en Instagram.
--
-- Lo que se comprueba, por este orden: que el TOKEN no se lee desde la API
-- ni siendo su dueno, que cada uno ve solo sus propias publicaciones, que
-- nadie puede inventarse una, que descartar solo vale sobre lo propio y que
-- la cuenta vinculada es inmutable desde la aplicacion.
--
-- NINGUNA POLITICA EXISTENTE CAMBIA: son dos tablas nuevas y tres columnas
-- en `profiles`.
-- ---------------------------------------------------------------------
insert into public.instagram_connections (user_id, ig_user_id, username, access_token) values
  ('00000000-0000-0000-0000-00000000000a', 'ig-alice', 'alice_ig', 'token-de-alice'),
  ('00000000-0000-0000-0000-00000000000b', 'ig-bob',   'bob_ig',   'token-de-bob');

insert into public.fichas_propuestas (id, user_id, ig_media_id, ig_username, origen, caption) values
  ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
   'media-1', 'alice_ig', 'importacion', 'Resena de Alice'),
  ('e0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b',
   'media-2', 'bob_ig',   'importacion', 'Resena de Bob');

-- 154. El token no se lee desde la API NI SIENDO SU DUENO. La tabla tiene
-- RLS activada y cero politicas a proposito: el usuario no necesita ver su
-- token, solo saber que esta conectado, y eso se lo dice profiles.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    perform set_config('test.n', (select count(*)::text from public.instagram_connections), true);
  exception when others then
    perform set_config('test.n', 'denegado', true);
  end;
end $$;
reset role;
select is(current_setting('test.n'), 'denegado',
  '154. instagram_connections no se lee desde la API ni siendo su dueno');

-- 155. Y el segundo cerrojo: `authenticated` no tiene ni el privilegio de
-- tabla. En este proyecto los privilegios son explicitos y no se heredan.
select is(
  has_table_privilege('authenticated', 'public.instagram_connections', 'SELECT'),
  false,
  '155. authenticated no tiene privilegio SELECT sobre instagram_connections'
);

-- 156. Cada uno ve sus propias publicaciones encoladas.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*)::text from public.fichas_propuestas), true); end $$;
reset role;
select is(current_setting('test.n'), '1',
  '156. Alice ve su publicacion encolada, y solo la suya');

-- 157. Y no ve la de Bob. Es el mismo numero mirado desde el otro lado: si
-- la politica fuese `using (true)`, el caso 156 habria dicho 2.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n',
  (select count(*)::text from public.fichas_propuestas
    where id = 'e0000000-0000-0000-0000-000000000002'), true); end $$;
reset role;
select is(current_setting('test.n'), '0',
  '157. Alice NO ve la publicacion de Bob');

-- 158. Nadie se inventa una publicacion desde la API. No hay politica de
-- INSERT ni grant: si lo hubiera, se podria colar texto en la cola de otro,
-- o reescribir el propio despues de que el modelo lo leyera.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.fichas_propuestas (user_id, ig_media_id, ig_username, origen)
    values ('00000000-0000-0000-0000-00000000000a', 'media-falsa', 'alice_ig', 'importacion');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', 'denegado', true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), 'denegado',
  '158. No se puede insertar una publicacion desde la API');

-- 159. Descartar vale sobre lo propio y NO sobre lo ajeno. La funcion es
-- security definer, asi que se salta RLS: lo unico que la acota es su propio
-- `where user_id = auth.uid()`, y por eso hay que probarlo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform public.ficha_descartar('e0000000-0000-0000-0000-000000000002'); end $$;
reset role;
select is(
  (select estado from public.fichas_propuestas where id = 'e0000000-0000-0000-0000-000000000002'),
  'pendiente',
  '159. ficha_descartar no toca la publicacion de otro'
);

-- 160. La cuenta vinculada es INMUTABLE desde la aplicacion. Sin el trigger,
-- `profiles_update` dejaria a cualquiera ponerse el @usuario de otro y
-- quedarse con sus resenas: RLS no sabe distinguir columnas (§4.20).
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin
  update public.profiles set instagram_username = 'cuenta_de_otro'
   where id = '00000000-0000-0000-0000-00000000000a';
exception when others then null;
end $$;
reset role;
select is(
  (select instagram_username from public.profiles
    where id = '00000000-0000-0000-0000-00000000000a'),
  null,
  '160. profiles.instagram_username no se puede escribir desde la aplicacion'
);


-- 161-164. La cola deja de ser "de Instagram" (30-12-2026,
-- 20270106000000_fichas_propuestas.sql). Una ficha puede venir ahora de un
-- texto que la persona escribio o dicto, y se puede CORREGIR antes de
-- aprobarla. Ninguna politica cambia: lo que se prueba aqui son las tres
-- funciones `security definer`, que se saltan RLS y por tanto solo las acota
-- su propio `where user_id = auth.uid()`.

-- Dos fichas dictadas, sin `ig_media_id`. Que quepan las dos ya prueba algo:
-- el `unique (user_id, ig_media_id)` sigue en pie y no estorba, porque en
-- PostgreSQL dos NULL no chocan.
insert into public.fichas_propuestas (id, user_id, origen, texto_original, estado, extraido) values
  ('e0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a',
   'dictado', 'he leido el quijote, le doy 4 estrellas', 'pendiente',
   '{"esResena":true,"titulo":"El Quijote","autor":"Cervantes","valoracion":4}'::jsonb),
  ('e0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a',
   'dictado', 'otro libro cualquiera', 'descartado', null);

-- 161. Editar vale sobre lo propio.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform public.ficha_editar('e0000000-0000-0000-0000-000000000003',
  'Don Quijote de la Mancha', 'Miguel de Cervantes', 4.5, 'Me gusto mucho'); end $$;
reset role;
select is(
  (select extraido->>'titulo' from public.fichas_propuestas
    where id = 'e0000000-0000-0000-0000-000000000003'),
  'Don Quijote de la Mancha',
  '161. ficha_editar corrige la propuesta propia');

-- 162. Y NO toca el texto original. Es la prueba de donde salio la ficha: si
-- se pudiera reescribir, un error del modelo se convertiria en un recuerdo
-- falso y no habria forma de ver que paso.
select is(
  (select texto_original from public.fichas_propuestas
    where id = 'e0000000-0000-0000-0000-000000000003'),
  'he leido el quijote, le doy 4 estrellas',
  '162. ficha_editar no reescribe el texto que leyo el modelo');

-- 163. Editar NO vale sobre lo ajeno. La funcion es security definer, asi
-- que RLS no la frena: lo unico que la acota es su propio where.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform public.ficha_editar('e0000000-0000-0000-0000-000000000002',
  'Titulo colado', 'Autor colado', 1, 'texto colado'); end $$;
reset role;
select is(
  (select caption from public.fichas_propuestas
    where id = 'e0000000-0000-0000-0000-000000000002'),
  'Resena de Bob',
  '163. ficha_editar no toca la ficha de otro');

-- 164. Recuperar lo descartado, que hasta hoy no se podia desde la
-- aplicacion: una ficha descartada por error se perdia para siempre.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform public.ficha_recuperar('e0000000-0000-0000-0000-000000000004'); end $$;
reset role;
select is(
  (select estado from public.fichas_propuestas
    where id = 'e0000000-0000-0000-0000-000000000004'),
  'pendiente',
  '164. ficha_recuperar devuelve a pendiente lo propio descartado');

-- ------------------------------------ directorio de personas (CLAUDE.md §12)
-- DEROGA la decision expresa de "no hay autocompletado de usuarios": desde el
-- 31-12-2026 se busca por una parte del nombre. Lo que la acota es la propia
-- funcion, que es security definer: minimo 3 caracteres, 3 paginas de 20,
-- fuera los bloqueos en los dos sentidos y fuera quien se haya quitado.

-- 165. Alice encuentra a Carol escribiendo solo una parte de su nombre.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
-- ACOTADO POR ID, no por `count(*)` a secas (02-01-2027). La suite corre
-- contra la MISMA base que la bateria de Playwright, y esta deja cuentas de
-- prueba con nombres corrientes: el 02-01-2027 habia 22 perfiles `bob_*`
-- vivos, y el caso 168 —que hacia `select vinculo from buscar_personas('bob')`
-- esperando UNA fila— reventaba la suite entera con "more than one row
-- returned by a subquery". No es un fallo del producto ni del cambio que se
-- estaba probando: es un fixture que daba por supuesto que nadie mas se
-- llama asi. Los cuatro casos del directorio se acotan al id del fixture.
do $$ begin perform set_config('test.n', (select count(*) from public.buscar_personas('car')
  where id = '00000000-0000-0000-0000-00000000000c')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '165. buscar_personas encuentra por una parte del nombre');

-- 166. Con dos caracteres no devuelve nada. Es el freno que impide sacar
-- media base de datos escribiendo una letra.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.buscar_personas('ca'))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '166. buscar_personas no responde a menos de 3 caracteres');

-- 167. Un bloqueado no sale, aunque se escriba su nombre entero. Alice tiene
-- bloqueado a Dave desde el caso 11.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.buscar_personas('dave')
  where id = '00000000-0000-0000-0000-00000000000d')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '167. buscar_personas no devuelve a un bloqueado');

-- 168. Y devuelve el vinculo que ya tienes, que es lo que deja pintar el
-- boton correcto sin una consulta por fila.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', (select vinculo from public.buscar_personas('bob')
  where id = '00000000-0000-0000-0000-00000000000b'), true); end $$;
reset role;
-- DECIA 'contacto' y se reescribe, no se silencia: el vinculo paso a ser
-- direccional el 31-12-2026 y tiene cinco estados, no cuatro. Alice y Bob se
-- siguen en los dos sentidos, asi que es 'mutuo'.
select is(current_setting('test.s'), 'mutuo', '168. buscar_personas dice que Alice y Bob se siguen');

-- 169. Quien se quita del directorio deja de salir. Es el interruptor de Mi
-- cuenta, y es lo unico que devuelve a alguien a como estaba antes de hoy.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
update public.profiles set discoverable = false where id = '00000000-0000-0000-0000-00000000000c';
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.buscar_personas('car')
  where id = '00000000-0000-0000-0000-00000000000c')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '169. quien se quita del directorio no sale en la busqueda');

-- 170. Y entonces su foto vuelve a estar tapada para un desconocido. Es la
-- otra mitad del interruptor: no sirve de nada salir de la lista si la cara
-- se sigue viendo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true); end $$;
insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-0000-0000-00000000000c/foto.webp');
-- Mira ALICE, no Bob: Bob sigue a Carol desde el fixture del caso 69,
-- asi que veria su foto por la via de siempre y esto no probaria nada.
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from storage.objects
  where bucket_id = 'avatars'
    and name = '00000000-0000-0000-0000-00000000000c/foto.webp')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '170. la foto de quien no esta en el directorio sigue tapada');

-- 171. Nadie cambia la preferencia de otro. No hace falta trigger: la columna
-- vive en profiles, cuya politica de update solo deja escribir lo propio.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
update public.profiles set discoverable = true where id = '00000000-0000-0000-0000-00000000000c';
reset role;
select is(
  (select discoverable from public.profiles where id = '00000000-0000-0000-0000-00000000000c'),
  false,
  '171. nadie devuelve a otro al directorio');

-- ------------------------------------ reportar un comentario (CLAUDE.md §4.16)
-- No anade moderacion previa: el autor sigue borrando los suyos y el dueno
-- del evento los de su muro. Esto solo abre una via para avisar.

-- 172. Bob reporta el comentario que Alice dejo en su evento, y el texto
-- viaja con el reporte. ESO COPIA CONTENIDO a proposito: un reporte de algo
-- ya borrado no se puede revisar.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
-- Un comentario PROPIO de esta prueba, y en un alta PROPIA de Alice. El de
-- los casos 67-74 ya no existe (el 74 lo borra a proposito), y el evento de
-- Bob ya no esta en el feed de Alice a estas alturas de la suite: comentar en
-- lo suyo es lo unico que no depende de nada de lo anterior.
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
insert into public.comment_altas (id, event_id, author_id, body, spoiler)
values ('e0000000-0000-0000-0000-000000000201',
        'b0000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-00000000000a', 'Que ganas de leerlo', false);
-- El texto va LITERAL, no leido de la tabla, que es lo que hara la aplicacion:
-- quien reporta tiene el comentario delante en la pantalla. Asi la prueba no
-- depende de que el reportante pueda volver a leerlo.
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
insert into public.reports (reporter_id, target_user_id, reason, comment_alta_id, comment_text)
values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a',
        'Spam', 'e0000000-0000-0000-0000-000000000201', 'Que ganas de leerlo');
reset role;
select is(
  (select comment_text from public.reports
    where comment_alta_id = 'e0000000-0000-0000-0000-000000000201'),
  'Que ganas de leerlo',
  '172. un reporte de comentario guarda el texto denunciado');

-- 173. Un reporte no puede senalar a la vez a un comentario de un alta y a
-- uno de una lectura: son dos tablas y cada comentario vive en una.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.reports (reporter_id, target_user_id, reason, comment_alta_id, comment_lectura_id)
    values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a',
            'Dos a la vez', 'e0000000-0000-0000-0000-000000000201',
            'e0000000-0000-0000-0000-000000000201');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '23514', '173. un reporte senala a un solo comentario');


-- ---------------------------------------------------------------------------
-- 174-177. public.libros_mas_leidos (31-12-2026)
-- ---------------------------------------------------------------------------
-- Hermana de libros_de_la_semana (casos 98-102) y con los mismos limites, mas
-- uno propio: descuenta las cuentas de prueba (§9), que es lo que el 29-12-2026
-- enseño «Patria» como leido por 12 personas cuando 11 eran robots.

-- Dos fixtures: una obra que solo se lee en privado y otra que solo lee una
-- cuenta de prueba. Ninguna de las dos debe salir.
-- Fixtures propios, y NO se reusan los del principio: el caso 234 pone
-- b0000000-...-0001 en privado y el recorte en cascada se lleva por delante
-- sus lecturas, asi que para cuando llega este bloque aquella obra ya no
-- cuenta. Salio rojo al primer intento.
insert into public.works (id, original_title, data_source, verified) values
  ('10000000-0000-0000-0000-000000000059', 'Lo lee todo el mundo', 'catalog', true),
  ('10000000-0000-0000-0000-000000000060', 'Solo en privado', 'catalog', true),
  ('10000000-0000-0000-0000-000000000061', 'Solo lo leen robots', 'catalog', true);

insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility) values
  ('b0000000-0000-0000-0000-000000000059', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000059', 'read', 'owned', 'contacts'),
  ('b0000000-0000-0000-0000-000000000060', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000060', 'read', 'owned', 'private'),
  ('b0000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-00000000000c',
   '10000000-0000-0000-0000-000000000061', 'read', 'owned', 'contacts');

insert into public.reading_sessions (id, user_book_id, user_id, finished_on, outcome, visibility) values
  ('c0000000-0000-0000-0000-000000000059', 'b0000000-0000-0000-0000-000000000059',
   '00000000-0000-0000-0000-00000000000a', '2026-05-01', 'finished', 'contacts'),
  ('c0000000-0000-0000-0000-000000000060', 'b0000000-0000-0000-0000-000000000060',
   '00000000-0000-0000-0000-00000000000a', '2026-05-01', 'finished', 'private'),
  ('c0000000-0000-0000-0000-000000000061', 'b0000000-0000-0000-0000-000000000061',
   '00000000-0000-0000-0000-00000000000c', '2026-05-01', 'finished', 'contacts');

-- Carol pasa a ser cuenta de prueba. El trigger de inmutabilidad repone el
-- valor cuando auth.uid() no es nulo, y las claims de un caso anterior siguen
-- puestas (set_config local dura toda la transaccion): hay que vaciarlas
-- antes o la marca no se escribe. Tambien salio rojo al primer intento.
do $$ begin perform set_config('request.jwt.claims', '', true); end $$;
update public.profiles set is_test = true
 where id = '00000000-0000-0000-0000-00000000000c';

-- 174. Sin sesion no se puede ni ejecutar: el grant es solo para authenticated.
set local role anon;
do $$ begin
  begin
    perform public.libros_mas_leidos(20);
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501',
  '174. libros_mas_leidos no se sirve sin sesion');

-- 175. Con sesion devuelve el recuento del libro que si se comparte.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin
  perform set_config('test.cuenta',
    coalesce((select lecturas::text from public.libros_mas_leidos(50)
               where work_id = '10000000-0000-0000-0000-000000000059'), '0'), true);
end $$;
reset role;
select is(current_setting('test.cuenta'), '1',
  '175. libros_mas_leidos cuenta la lectura compartida');

-- 176. Lo privado no alimenta un numero publico, aunque sea anonimo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin
  perform set_config('test.cuenta',
    (select count(*)::text from public.libros_mas_leidos(50)
      where work_id = '10000000-0000-0000-0000-000000000060'), true);
end $$;
reset role;
select is(current_setting('test.cuenta'), '0',
  '176. libros_mas_leidos no cuenta una lectura privada');

-- 177. Y las cuentas de la bateria no inflan el recuento.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true); end $$;
do $$ begin
  perform set_config('test.cuenta',
    (select count(*)::text from public.libros_mas_leidos(50)
      where work_id = '10000000-0000-0000-0000-000000000061'), true);
end $$;
reset role;
select is(current_setting('test.cuenta'), '0',
  '177. libros_mas_leidos no cuenta las cuentas de prueba');


-- ---------------------------------------------------------------------------
-- 178-193. Seguir (31-12-2026, CLAUDE.md §4.24)
-- ---------------------------------------------------------------------------
--
-- El cambio entero cabe en el tramo del medio de `can_view`: 'contacts' deja
-- de preguntar `are_contacts(a, b)` —simetrica— y pasa a preguntar
-- `me_sigue(owner, viewer)` —direccional—. Lo que sigue prueba las dos mitades
-- que antes no se podian ni escribir: que seguir a alguien NO le deja ver lo
-- tuyo, y que un perfil privado tiene que aceptar.
--
-- Tres personas nuevas, para no arrastrar el estado de los casos anteriores:
--   Nora (publica)  Omar (privado)  Pepe (el que bloquea)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000031', 'nora@test.local', '{"username":"nora"}'),
  ('00000000-0000-0000-0000-000000000032', 'omar@test.local', '{"username":"omar"}'),
  ('00000000-0000-0000-0000-000000000033', 'pepe@test.local', '{"username":"pepe"}');

update public.profiles set profile_visibility = 'contacts'
 where id = '00000000-0000-0000-0000-000000000032';

insert into public.works (id, original_title, data_source, verified) values
  ('10000000-0000-0000-0000-000000000070', 'Libro de Nora', 'catalog', true),
  ('10000000-0000-0000-0000-000000000071', 'Libro de Omar', 'catalog', true),
  ('10000000-0000-0000-0000-000000000072', 'Libro publico de Pepe', 'catalog', true);

-- OJO CON `wishlist_visibility`, que es lo que cazaron los casos 180 y 182 al
-- primer intento. `user_books_select` no mira `visibility` cuando el estado es
-- 'to_read': mira `wishlist_visibility`, que es independiente a proposito
-- (CLAUDE.md §3). Dejandola al default, estos libros nacian PUBLICOS —el
-- default sale del perfil, y desde el 31-12-2026 un perfil nace publico— y los
-- dos casos daban 1 en vez de 0 sin probar nada de lo que dicen probar. Se
-- fijan LAS DOS columnas.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility, wishlist_visibility) values
  ('b0000000-0000-0000-0000-000000000170', '00000000-0000-0000-0000-000000000031',
   '10000000-0000-0000-0000-000000000070', 'to_read', 'owned', 'contacts', 'contacts'),
  ('b0000000-0000-0000-0000-000000000171', '00000000-0000-0000-0000-000000000032',
   '10000000-0000-0000-0000-000000000071', 'to_read', 'owned', 'contacts', 'contacts'),
  ('b0000000-0000-0000-0000-000000000172', '00000000-0000-0000-0000-000000000033',
   '10000000-0000-0000-0000-000000000072', 'to_read', 'owned', 'public', 'public');

-- 178. Perfil PUBLICO: el seguimiento nace aceptado, sin que nadie confirme.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031');
reset role;
select is(
  (select status::text from public.follows
    where follower_id = '00000000-0000-0000-0000-000000000032'
      and followee_id = '00000000-0000-0000-0000-000000000031'),
  'accepted',
  '178. Seguir a un perfil publico entra aceptado al momento');

-- 179. Y entonces Omar ve el libro de Nora, que es de seguidores.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books
  where user_id = '00000000-0000-0000-0000-000000000031')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '179. Quien sigue a un perfil publico ve lo de sus seguidores');

-- 180. EL SEGUIMIENTO ES DIRECCIONAL, y este es el caso que con el modelo de
-- contactos no se podia ni plantear: Omar sigue a Nora, pero Nora NO sigue a
-- Omar, asi que Nora NO ve el libro de seguidores de Omar.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books
  where user_id = '00000000-0000-0000-0000-000000000032')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '180. Que alguien te siga no te deja ver lo suyo: el seguimiento es direccional');

-- 181. Perfil PRIVADO: el seguimiento nace pendiente.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000032');
reset role;
select is(
  (select status::text from public.follows
    where follower_id = '00000000-0000-0000-0000-000000000031'
      and followee_id = '00000000-0000-0000-0000-000000000032'),
  'pending',
  '181. Seguir a un perfil privado queda pendiente');

-- 182. Y pendiente no es seguir: sigue sin ver nada.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books
  where user_id = '00000000-0000-0000-0000-000000000032')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '182. Un seguimiento pendiente no deja ver nada');

-- 183. NADIE SE AUTO-ACEPTA. La politica de update solo deja escribir al
-- SEGUIDO, asi que el update de Nora no toca ni una fila y sigue pendiente.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
update public.follows set status = 'accepted'
 where follower_id = '00000000-0000-0000-0000-000000000031'
   and followee_id = '00000000-0000-0000-0000-000000000032';
reset role;
select is(
  (select status::text from public.follows
    where follower_id = '00000000-0000-0000-0000-000000000031'
      and followee_id = '00000000-0000-0000-0000-000000000032'),
  'pending',
  '183. Quien sigue no puede aceptarse a si mismo');

-- 184. Lo acepta el seguido, y entonces si ve.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
update public.follows set status = 'accepted'
 where follower_id = '00000000-0000-0000-0000-000000000031'
   and followee_id = '00000000-0000-0000-0000-000000000032';
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.user_books
  where user_id = '00000000-0000-0000-0000-000000000032')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '184. Aceptada la solicitud, el seguidor ve lo de seguidores');

-- 185. Nadie sigue en nombre de otro.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.follows (follower_id, followee_id)
    values ('00000000-0000-0000-0000-000000000033', '00000000-0000-0000-0000-000000000031');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '185. No se puede seguir a alguien en nombre de otro');

-- 186. Ni seguir con un bloqueo de por medio.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000033","role":"authenticated"}', true); end $$;
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-0000-0000-000000000033', '00000000-0000-0000-0000-000000000031');
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
do $$ begin
  begin
    insert into public.follows (follower_id, followee_id)
    values ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000033');
    perform set_config('test.err', 'none', true);
  exception when others then
    perform set_config('test.err', sqlstate, true);
  end;
end $$;
reset role;
select is(current_setting('test.err'), '42501', '186. Un bloqueo impide seguir');

-- 187. QUITARSE UN SEGUIDOR, que con el modelo de contactos no existia:
-- borra cualquiera de los dos.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
delete from public.follows
 where follower_id = '00000000-0000-0000-0000-000000000032'
   and followee_id = '00000000-0000-0000-0000-000000000031';
reset role;
select is(
  (select count(*)::int from public.follows
    where follower_id = '00000000-0000-0000-0000-000000000032'
      and followee_id = '00000000-0000-0000-0000-000000000031'),
  0,
  '187. El seguido puede quitarse un seguidor');

-- 188. Al ABRIR el perfil, los pendientes se aceptan solos: quedarian
-- colgando de una puerta que ya no existe.
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031');
update public.profiles set profile_visibility = 'contacts'
 where id = '00000000-0000-0000-0000-000000000031';
delete from public.follows
 where follower_id = '00000000-0000-0000-0000-000000000032'
   and followee_id = '00000000-0000-0000-0000-000000000031';
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000031');
update public.profiles set profile_visibility = 'public'
 where id = '00000000-0000-0000-0000-000000000031';
select is(
  (select status::text from public.follows
    where follower_id = '00000000-0000-0000-0000-000000000032'
      and followee_id = '00000000-0000-0000-0000-000000000031'),
  'accepted',
  '188. Abrir el perfil acepta los seguimientos pendientes');

-- 189. contadores_de_perfil: numeros y ni un nombre.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select seguidores::text from public.contadores_de_perfil(
  array['00000000-0000-0000-0000-000000000031']::uuid[])), true); end $$;
reset role;
select is(current_setting('test.n')::int, 1, '189. contadores_de_perfil cuenta los seguidores de cualquiera');

-- 190. Pero no con un bloqueo de por medio.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000033","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.contadores_de_perfil(
  array['00000000-0000-0000-0000-000000000031']::uuid[]))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '190. contadores_de_perfil no contesta con un bloqueo de por medio');

-- 191. La lista de seguidores de un perfil PUBLICO se puede mirar.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.s', coalesce((select string_agg(username, ',' order by username)
  from public.lista_seguimientos('00000000-0000-0000-0000-000000000031', 'seguidores')), ''), true); end $$;
reset role;
select is(current_setting('test.s'), 'omar', '191. La lista de seguidores de un perfil publico se ve');

-- 192. La de un perfil PRIVADO ajeno, no: es suya, como su biblioteca.
update public.profiles set profile_visibility = 'contacts'
 where id = '00000000-0000-0000-0000-000000000031';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*)
  from public.lista_seguimientos('00000000-0000-0000-0000-000000000031', 'seguidores'))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0, '192. La lista de seguidores de un perfil privado ajeno esta tapada');

-- 193. DESCUBRIR: lo publico de quien NO sigues. Pepe no sigue a nadie de
-- aqui, asi que su alta publica le sale a Omar, que tampoco le sigue; y lo de
-- Nora, a quien si sigue, NO sale: eso esta en la otra pestana.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.descubrir_altas
  where actor_id in ('00000000-0000-0000-0000-000000000033',
                     '00000000-0000-0000-0000-000000000031'))::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1,
  '193. Descubrir trae lo publico de quien no sigues, y no lo de quien si');

-- 194-195. Salir (o no) en los buscadores (31-12-2026).
-- `indexable` NO es autorizacion (§4.1): no decide quien ve que, decide si se
-- le pide a un robot que no guarde la pagina. Quien lo tape de verdad sigue
-- siendo can_view. Aqui se comprueban las dos unicas cosas que importan: que
-- nace a true —es una preferencia, no el registro de un hecho, al reves que
-- terms_accepted_at— y que nadie la cambia por otro.

-- 194. Nace permitido.
select is(
  (select indexable from public.profiles where id = '00000000-0000-0000-0000-000000000031'),
  true,
  '194. Un perfil nuevo nace indexable');

-- 195. Y nadie cambia la preferencia de otro: no hace falta trigger, porque
-- profiles_update solo deja escribir lo propio.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}', true); end $$;
update public.profiles set indexable = false where id = '00000000-0000-0000-0000-000000000031';
reset role;
select is(
  (select indexable from public.profiles where id = '00000000-0000-0000-0000-000000000031'),
  true,
  '195. Nadie saca a otro de los buscadores');

-- ---------------------------------------------------------------------
-- 196-201. A quien seguir: public.personas_sugeridas (02-01-2027).
--
-- DECIMO caso del patron de §4.13, §4.16, §4.17, §4.19, §4.23 y las dos de
-- §12. Se comprueba lo mismo que en el directorio, porque ensena lo mismo:
-- que no sale uno mismo, que no sale a quien ya sigues, que respeta
-- `discoverable`, que un bloqueo la filtra en los DOS sentidos, que el
-- "en comun" no cuenta lo privado y que anon no puede ejecutarla.
-- ---------------------------------------------------------------------

-- 196. No te sugiere a ti mismo.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.personas_sugeridas(20)
  where id = '00000000-0000-0000-0000-00000000000a')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '196. personas_sugeridas no se sugiere a uno mismo');

-- 197. Ni a quien ya sigues: Alice sigue a Nora desde los casos 178-193.
insert into public.follows (follower_id, followee_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000031')
on conflict do nothing;
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.personas_sugeridas(20)
  where id = '00000000-0000-0000-0000-000000000031')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '197. personas_sugeridas no sugiere a quien ya sigues');

-- OJO: LA SUITE CORRE CONTRA LA BASE DE PRODUCCION, donde hay cientos de
-- perfiles reales, y `personas_sugeridas` devuelve 20 como mucho. Buscar a
-- Omar en esa lista daria 0 por paginacion y no por el interruptor, o sea un
-- caso que no prueba lo que dice. Se le da a Alice el MISMO libro que tiene
-- Omar: como esa obra solo existe dentro de esta transaccion, Omar es el
-- unico con `en_comun = 1` y sale el primero.
insert into public.user_books (id, user_id, work_id, reading_status, ownership, visibility, wishlist_visibility) values
  ('b0000000-0000-0000-0000-000000000173', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-000000000071', 'to_read', 'owned', 'contacts', 'contacts');

-- 198. Quien se quita del directorio no se sugiere.
update public.profiles set discoverable = false
  where id = '00000000-0000-0000-0000-000000000032';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.personas_sugeridas(20)
  where id = '00000000-0000-0000-0000-000000000032')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '198. personas_sugeridas respeta discoverable');

-- 199. Y vuelve a salir al volver al directorio: el interruptor es del dueno
--      y se puede deshacer, al reves que lo que borra un trigger.
update public.profiles set discoverable = true
  where id = '00000000-0000-0000-0000-000000000032';
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.personas_sugeridas(20)
  where id = '00000000-0000-0000-0000-000000000032')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 1,
  '199. Volver al directorio devuelve la sugerencia');

-- 200. Un bloqueo la filtra, y mira los DOS sentidos. Quien mira es NORA,
--      porque el bloqueo vivo al final de la suite es el de Pepe sobre ella
--      (caso 186): Pepe bloqueo, no Nora, y aun asi Pepe no debe salirle.
set local role authenticated;
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}', true); end $$;
do $$ begin perform set_config('test.n', (select count(*) from public.personas_sugeridas(20)
  where id = '00000000-0000-0000-0000-000000000033')::text, true); end $$;
reset role;
select is(current_setting('test.n')::int, 0,
  '200. Un bloqueo, en cualquier sentido, saca de las sugerencias');

-- 201. Y no se sirve sin sesion.
select is(has_function_privilege('anon', 'public.personas_sugeridas(int)', 'execute'), false,
  '201. anon no puede ejecutar personas_sugeridas()');

select * from finish();
rollback;
