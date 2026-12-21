-- Los privilegios de tabla que le faltaban a push_subscriptions.
--
-- En este proyecto los grants son explicitos tabla por tabla (ver
-- 20261212040000_grants_authenticated.sql y las migraciones de reacciones,
-- comentarios y notificaciones): una tabla nueva en 'public' NO los hereda.
-- La migracion anterior (20261231060000) dio el execute de las dos funciones
-- y se dejo estos dos, que son de dos clases distintas:
--
-- 1. service_role. Es el que de verdad hacia falta YA: /api/push lee las
--    suscripciones del destinatario, actualiza last_ok_at cuando el envio
--    sale bien y borra la fila cuando el navegador contesta 404 o 410. Sin
--    estos privilegios ese endpoint habria fallado al mandar la primera
--    notificacion, en produccion y en silencio.
--
-- 2. authenticated. La politica push_subscriptions_select ya promete que uno
--    ve sus propias suscripciones, y una politica sin su grant es una promesa
--    que no se cumple. Es ademas lo que hace que el caso 138 pruebe algo: con
--    el grant puesto, el aislamiento lo sujeta la RLS (§4.1) y no la ausencia
--    de un privilegio, que es mas fragil -- el dia que alguien diera el grant,
--    nada saltaria.
--
-- Sigue sin haber politicas de INSERT, UPDATE ni DELETE para authenticated
-- (caso 141): se escribe solo por las dos funciones security definer, que no
-- reciben el id del usuario. Ninguna politica cambia: esto son privilegios de
-- tabla, no autorizacion de filas.

grant select on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;
