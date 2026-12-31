-- ---------------------------------------------------------------------------
-- Lo más leído en Libbook (31-12-2026)
-- ---------------------------------------------------------------------------
--
-- POR QUÉ: quien acaba de llegar no tiene libros ni contactos, así que Inicio
-- y Biblioteca le quedan vacíos y no hay nada que mirar. Es el embudo medido
-- del 29-12-2026 (§8) visto desde el otro lado: no es solo que no sepa cómo
-- añadir un libro, es que no sabe cuál.
--
-- ES HERMANA DE `libros_de_la_semana` (§4.19) y sigue su patrón al pie de la
-- letra, que es el de §4.13, §4.16, §4.17 y las dos de §12: `security
-- definer`, escrita y probada en la base, nunca una excepción en el frontend.
--
--   * NO SE PUEDE HACER CON EL CLIENTE DEL USUARIO, y por eso existe: RLS
--     solo le deja ver lo suyo y lo de sus contactos visibles, así que un
--     `count` suyo contaría tres de quince. Contar de verdad exige saltarse
--     RLS, y saltársela solo se hace dentro de una función acotada.
--   * SIN PARÁMETROS DE USUARIO. El único que toma es cuántas filas quiere, y
--     va recortado a 50. Es la defensa principal: no se puede preguntar
--     "¿cuántos han leído ESTE libro?" ni sondear a nadie.
--   * LO PRIVADO NO CUENTA, la misma vara que el feed (§4.5).
--   * QUÉ NO DEVUELVE: ni un id de usuario, ni un nombre, ni una reseña. Solo
--     `work_id` y un entero. El título, la portada y el autor los pide la app
--     a `works`/`editions`/`work_contributors`, que son catálogo y los lee
--     cualquiera. NINGUNA POLÍTICA CAMBIA: esto es un recuento, no un permiso.
--   * UN BLOQUEO NO LA FILTRA, por lo mismo que en §4.19: si el número
--     cambiara según quién mira, comparar dos pantallas diría quién ha
--     bloqueado a quién. Y aquí no se "ve" a nadie: no sale ni un nombre.
--
-- LO QUE SÍ CAMBIA RESPECTO A LA DE LA SEMANA, y es a propósito:
--
--   * NO HAY VENTANA DE TIEMPO. Es el acumulado, que es lo que sirve para
--     descubrir: la semana pasada, con una beta de 20 personas, son recuentos
--     de uno o dos (§4.19 ya lo avisaba).
--   * DESCUENTA LAS CUENTAS DE PRUEBA (`profiles.is_test`, §9). La de la
--     semana no lo hace, y el 29-12-2026 eso enseñó «Patria» como "leído por
--     12 personas" cuando 11 eran robots de la batería. Aquello se arregló
--     borrando las cuentas, pero la batería vuelve a correr y vuelve a
--     dejarlas: aquí se descuentan en el propio `where`, que es donde no se
--     olvida. `libros_de_la_semana` se deja como está a propósito, para no
--     cambiar hoy una pantalla que lleva dos semanas en producción.
create function public.libros_mas_leidos(p_limite integer default 20)
returns table (
  work_id  uuid,
  lecturas integer
)
language sql stable security definer set search_path = '' as $$
  select ub.work_id, count(distinct rs.user_id)::integer as lecturas
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  join public.profiles p on p.id = rs.user_id
  where rs.outcome = 'finished'
    and rs.visibility <> 'private'
    -- Las cuentas de la batería no alimentan un número que se enseña.
    and not p.is_test
    -- Hay que haber iniciado sesión, como en las otras funciones acotadas:
    -- esto no se sirve a `anon`.
    and (select auth.uid()) is not null
  group by ub.work_id
  -- `work_id` como segundo criterio para que el orden sea estable entre dos
  -- llamadas con el mismo recuento.
  order by lecturas desc, ub.work_id
  limit least(greatest(coalesce(p_limite, 20), 1), 50);
$$;

comment on function public.libros_mas_leidos(integer) is
  'Las obras que más gente ha terminado en Libbook, con su recuento. security definer acotado: sin identidades en la salida, sin contar lo privado y sin contar las cuentas de prueba.';

revoke execute on function public.libros_mas_leidos(integer) from public, anon;
grant execute on function public.libros_mas_leidos(integer) to authenticated;
