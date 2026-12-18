-- Libros de la semana (18-12-2026).
--
-- PARA QUÉ. Un recuento de los libros que más gente terminó la semana pasada,
-- con su número, para enseñarlo en Inicio. Es lo primero de Libralia que no
-- habla de ti ni de tu círculo: lo que está leyendo la casa entera.
--
-- POR QUÉ UNA FUNCIÓN Y NO UNA CONSULTA. Porque con el cliente del usuario
-- NO SE PUEDE: RLS solo le deja ver sus filas y las de sus contactos
-- visibles, así que un `count` suyo contaría tres de quince y el número
-- sería mentira. Contar de verdad exige saltarse RLS, y saltársela solo se
-- hace aquí dentro, escrito y probado en la base (§4.1), nunca en el
-- frontend.
--
-- SIN PARÁMETROS, como `mis_bloqueados()` / `mis_reportes()` (§12). Es la
-- defensa principal: no se puede preguntar "¿cuántos han leído ESTE libro?"
-- ni sondear a una persona. Devuelve cinco obras y su número, y ya.
--
-- QUÉ CUENTA, Y QUÉ NO:
--
--   * Solo lecturas TERMINADAS (`outcome = 'finished'`).
--   * Por `created_at`, no por `finished_on`. La fecha de fin es opcional
--     desde el 14-12-2026 (§5.7) y la mayoría de las lecturas no la tienen:
--     ordenar por ella dejaría fuera casi todo. `created_at` es cuándo se
--     registró la lectura, que es justo lo que significa "esta semana".
--   * Una persona cuenta UNA VEZ por obra (`count(distinct user_id)`): una
--     relectura es otra fila y no debe inflar el número.
--   * NO cuenta lo privado. Decisión expresa: quien puso su biblioteca en
--     privado no alimenta un número público, aunque sea anónimo. Es la misma
--     vara que el feed (§4.5), `visibility <> 'private'`, aplicada aquí
--     sobre la lectura.
--
-- NO ES PERMISO, ES UN RECUENTO. No devuelve quién leyó qué: ni un id, ni un
-- nombre, ni una reseña. Ninguna política cambia y la matriz de permisos no
-- se mueve; lo único que sale de aquí es `work_id` y un entero. El título,
-- la portada y el autor los pide la app por su cuenta a `works`/`editions`,
-- que son catálogo y ya los lee cualquiera (`works_select`,
-- `editions_select`, ambas `using (true)`).
--
-- UN BLOQUEO NO LA FILTRA, a propósito. El recuento es el mismo para todo el
-- mundo: si cambiara según quién mira, comparar dos pantallas diría quién ha
-- bloqueado a quién, y además nadie "ve" aquí a nadie. Es el mismo criterio
-- que en `mis_bloqueados()`, donde tapar habría vaciado la función.
--
-- LA SEMANA es natural y completa: de lunes a domingo en hora de Madrid, y
-- se enseña desde el lunes siguiente. Durante toda la semana en curso se ve
-- la anterior, que es lo pedido: un número que no se mueve mientras lo miras.
-- Efecto conocido y aceptado: la primera semana de vida devuelve cero filas,
-- y la sección sencillamente no se pinta.
--
-- ADITIVA: no toca ninguna tabla, ninguna política ni ninguna función que ya
-- existan. Mientras nadie la llame, no cambia nada para nadie.

create function public.libros_de_la_semana()
returns table (
  work_id  uuid,
  lecturas integer
)
language sql stable security definer set search_path = '' as $$
  with semana as (
    select
      (date_trunc('week', (now() at time zone 'Europe/Madrid')) - interval '7 days')
        at time zone 'Europe/Madrid' as desde,
      date_trunc('week', (now() at time zone 'Europe/Madrid'))
        at time zone 'Europe/Madrid' as hasta
  )
  select ub.work_id, count(distinct rs.user_id)::integer as lecturas
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  cross join semana s
  where rs.outcome = 'finished'
    and rs.visibility <> 'private'
    and rs.created_at >= s.desde
    and rs.created_at < s.hasta
    -- Hay que haber iniciado sesión, como en las otras cuatro funciones
    -- acotadas: esto no se sirve a `anon`.
    and (select auth.uid()) is not null
  group by ub.work_id
  -- `work_id` como segundo criterio para que el orden sea estable entre dos
  -- llamadas con el mismo número de lecturas.
  order by lecturas desc, ub.work_id
  limit 5;
$$;

comment on function public.libros_de_la_semana() is
  'Las 5 obras que más gente terminó la semana natural anterior, con su recuento. security definer acotado: sin parámetros, sin identidades en la salida, y sin contar lo privado.';

revoke execute on function public.libros_de_la_semana() from public, anon;
grant execute on function public.libros_de_la_semana() to authenticated;
