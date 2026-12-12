-- La tabla reports no tiene política de SELECT (solo Studio la lee, como superusuario, sin RLS).
-- "authenticated" necesita el privilegio de tabla para poder intentar un SELECT, pero RLS
-- igualmente le deniega todas las filas (conjunto vacío), que es el comportamiento esperado
-- (test 20 de privacy.test.sql): sin esto, el intento falla con "permission denied" en vez de
-- devolver 0 filas.
grant select on public.reports to authenticated, service_role;
