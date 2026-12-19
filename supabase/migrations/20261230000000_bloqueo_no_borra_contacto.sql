-- Bloquear ya no borra el contacto (19-12-2026).
--
-- DEROGA LA SEGUNDA MITAD DE §4.7 ("Bloquear elimina el contacto"), y hay
-- que decirlo en vez de borrarlo. Lo que NO cambia, y es lo que de verdad
-- protegía: **un bloqueado sigue sin ver nada, ni lo público**.
--
-- EL PROBLEMA. Bloquear borraba el vínculo, y desbloquear no lo devolvía
-- —no hay a qué volver, la fila ya no está—. Resultado: quien bloqueaba a
-- alguien "para ver cómo iba" y luego lo desbloqueaba se quedaba sin la
-- persona en ningún sitio: ni en contactos (borrado) ni en bloqueados
-- (deshecho). Pasó dos veces en la beta, el 16 y el 19 de diciembre, y las
-- dos tuvo que arreglarse mandando otra solicitud y esperando a que el otro
-- la aceptara. Un bloqueo es casi siempre reversible; borrar el contacto no
-- lo era.
--
-- POR QUÉ ES SEGURO, Y NO UNA CONCESIÓN. Borrar el contacto nunca fue lo
-- que impedía ver nada: `private.can_view` comprueba el bloqueo **antes**
-- que el contacto —dueño > bloqueo en ambos sentidos > público > contactos
-- > nada—, así que con un bloqueo vivo da `false` aunque la fila de
-- `contacts` siga ahí. El borrado era redundante, y encima destructivo.
--
-- Se comprobó una por una cada vía que usa `private.are_contacts`, que es la
-- que podría colarse si el vínculo sobrevive:
--
--   * `private.can_view`           -> el bloqueo va delante. Cubierto.
--   * `feed_altas` / `feed_lecturas` -> son `security_invoker`, así que las
--     filas pasan antes por la RLS de `user_books`/`reading_sessions`, que
--     es `can_view`. Cubierto.
--   * `private.feed_alta_visible` / `feed_lectura_visible` -> son
--     `security definer` (la RLS no les aplica) y por eso ya llamaban a
--     `can_view` explícitamente. Cubierto.
--
-- No hay ninguna cuarta. Lo prueban los casos 13, 14, 32, 55 y 81, que ya
-- existían y siguen en verde con el contacto en pie: ese es el argumento,
-- no este comentario.
--
-- LA CLÁUSULA "A MENOS QUE ÉL TAMBIÉN TE HAYA BLOQUEADO" sale sola y no
-- hace falta escribirla: `is_blocked_between` mira los dos sentidos, así
-- que mientras quede un bloqueo de cualquiera de los dos, `can_view` sigue
-- diciendo que no. Quitar el tuyo no deshace el suyo.
--
-- NINGUNA POLÍTICA CAMBIA. Solo se retira un trigger que borraba filas.
-- `contacts_insert` sigue impidiendo pedir contacto con un bloqueo de por
-- medio, que es lo que debe seguir haciendo.
--
-- NO ES RETROACTIVO, y no puede serlo: los vínculos que ya borró este
-- trigger no se pueden reconstruir, porque no quedó registro de que
-- existieran. Quien se quedó sin un contacto tiene que volver a pedirlo.

drop trigger if exists blocks_after_insert on public.blocks;
drop function if exists private.blocks_remove_contact();

comment on table public.blocks is
  'Bloqueos. Un bloqueo tapa todo en los dos sentidos vía private.can_view, pero NO borra el vínculo de contacto: al desbloquear se recupera, salvo que el otro también haya bloqueado.';
