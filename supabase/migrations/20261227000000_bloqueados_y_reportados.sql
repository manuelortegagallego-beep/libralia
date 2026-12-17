-- Ver a quién has bloqueado y a quién has reportado (17-12-2026).
--
-- PARA QUÉ. Bloquear a alguien era, hasta hoy, un callejón sin salida: el
-- bloqueo borra el contacto (§4.7) y `can_view` tapa su perfil, así que las
-- tres puertas de entrada a una ficha —`profiles_select`,
-- `find_user_by_username` y `tarjetas_de_perfil`, las dos últimas con su
-- `not private.is_blocked_between(...)`— dejan de encontrarlo. El botón
-- "Desbloquear" vive dentro de esa ficha, o sea dentro de la pantalla a la
-- que ya no se puede llegar. Reproducido el 16-12-2026 con una cuenta real:
-- un bloqueo puesto sin querer no se podía deshacer desde la app.
--
-- Lo mismo, en menor grado, con los reportes: no había forma de saber si un
-- reporte llegó a mandarse, ni qué se dijo en él.
--
-- DEROGA EN PARTE UN COMENTARIO DE 20261212020000_reports.sql, y conviene
-- decirlo en vez de borrarlo. Aquel decía:
--
--     "Por eso no hace falta (ni conviene) una política de SELECT para
--      authenticated: un usuario normal no debe poder listar reportes, ni
--      siquiera los suyos."
--
-- Sigue valiendo para los reportes AJENOS, que es lo que de verdad protegía:
-- nadie puede saber quién ha reportado a quién, ni si a él lo han reportado.
-- Lo que cambia es que uno ve LOS SUYOS. No se añade política de SELECT,
-- precisamente para no aflojar la tabla: se añade una función acotada, que
-- no admite filtros de quien la llama.
--
-- POR QUÉ FUNCIONES Y NO POLÍTICAS. `blocks_select` ya deja ver las filas
-- propias de `blocks`, así que los ids de a quién has bloqueado ya se podían
-- leer. Lo que falta es ponerles NOMBRE, y eso es justo lo que corta
-- `profiles_select`. Una política que lo permitiera habría que escribirla
-- sobre `profiles`, es decir aflojar la tabla más sensible de todas para
-- resolver dos listas. Una función `security definer` acotada hace lo mismo
-- sin tocar ninguna política, que es el patrón ya usado por
-- `reacciones_de_eventos` (§4.13), `comentarios_de_eventos` (§4.16) y
-- `tarjetas_de_perfil` (§4.17).
--
-- SIN PARÁMETROS, A PROPÓSITO. Las tres funciones anteriores reciben ids y
-- por eso tienen que defenderse de quien pregunte por lo que no es suyo.
-- Estas dos no reciben nada: devuelven lo de `auth.uid()` y nada más, así
-- que no hay nada que pedir de más. No permiten enumerar a nadie: solo sale
-- gente a la que uno mismo bloqueó o reportó, cuyo perfil por tanto ya tuvo
-- delante.
--
-- UN BLOQUEO NO LAS TAPA, al revés que en las otras tres. Es deliberado y es
-- el único sitio donde tiene que ser así: si `mis_bloqueados()` escondiera a
-- los bloqueados, devolvería siempre cero filas y no serviría para nada. En
-- `mis_reportes()` pasa algo parecido cuando el reporte acabó en bloqueo,
-- que es el camino que la app va a ofrecer. Tampoco se tapa cuando es el
-- OTRO quien ha bloqueado: la fila es el registro de un acto propio, y
-- dejarla sin nombre la volvería ilegible sin proteger nada que el usuario
-- no hubiera visto ya.
--
-- QUÉ DEVUELVEN, Y NADA MÁS: username y display_name. No el email, ni la
-- bio, ni `profile_visibility`, ni `share_activity`, ni nada de su
-- biblioteca.
--
-- ADITIVA: no toca ninguna tabla, ninguna política ni ninguna función que ya
-- existan. Mientras nadie las llame, no cambia nada para nadie.

create function public.mis_bloqueados()
returns table (
  id           uuid,
  username     text,
  display_name text,
  created_at   timestamptz
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
    -- Hay que haber iniciado sesión: sin sesión, `blocker_id = null` no
    -- casaría con nada, pero se dice explícitamente igual que en las otras.
    and (select auth.uid()) is not null
  order by b.created_at desc;
$$;

comment on function public.mis_bloqueados() is
  'A quién has bloqueado tú, con su nombre. security definer acotado: sin parámetros, solo lo de auth.uid(), y solo username y display_name.';

create function public.mis_reportes()
returns table (
  id           uuid,
  target_id    uuid,
  username     text,
  display_name text,
  reason       text,
  created_at   timestamptz
)
language sql stable security definer set search_path = '' as $$
  select r.id, p.id, p.username, p.display_name, r.reason, r.created_at
  from public.reports r
  join public.profiles p on p.id = r.target_user_id
  where r.reporter_id = (select auth.uid())
    and (select auth.uid()) is not null
  order by r.created_at desc;
$$;

comment on function public.mis_reportes() is
  'Los reportes que has mandado tú, con el motivo. security definer acotado: sin parámetros, solo lo de auth.uid(). Los reportes ajenos siguen sin poder leerse.';

revoke execute on function public.mis_bloqueados() from public, anon;
revoke execute on function public.mis_reportes() from public, anon;
grant execute on function public.mis_bloqueados() to authenticated;
grant execute on function public.mis_reportes() to authenticated;
