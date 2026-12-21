-- Notificaciones push (21-12-2026).
--
-- Avisan de tres cosas y solo de tres: un mensaje directo, un comentario en
-- un evento tuyo y una solicitud de contacto. Las demas notificaciones
-- (reacciones, aceptaciones, "se ha apuntado tu libro") siguen viviendo solo
-- dentro de la aplicacion: son las que menos urgen y las que mas ruido
-- harian en un movil.
--
-- NO VIAJA NI UNA PALABRA DEL CONTENIDO, y es lo primero que hay que
-- entender de este fichero. Una push sale del servidor de Apple o de Google
-- y se lee en la pantalla de bloqueo sin desbloquear el telefono. El aviso
-- dice QUIEN y DONDE —"Maripaz te ha escrito", "Ana ha comentado en
-- «Patria»"— y para leer el texto hay que abrir la aplicacion, donde manda
-- RLS como siempre. Es §4.9 llevado hasta el movil: el feed y las
-- notificaciones referencian, nunca copian. §4.20 ya acepto una excepcion
-- para los mensajes directos, porque ahi el mensaje ES el contenido; esto no
-- la amplia.
--
-- LO DISPARA UN TRIGGER, NO LA APP, por lo mismo que §4.15: la notificacion
-- ya nace de un trigger sobre contacts, comment_altas, comment_lecturas y
-- messages, asi que colgar la push del INSERT en `notifications` hace que
-- cubra todos esos caminos a la vez y los que se añadan despues. Mandarla
-- desde las acciones de servidor habria dejado la puerta abierta a olvidar
-- una.
--
-- Y SOLO AVISA DE LO QUE YA EXISTE: la fila de `notifications` se ha escrito
-- ya, con sus reglas de bloqueo y de visibilidad (§4.15). La push no decide
-- nada, solo toca el timbre. **Ninguna politica cambia.**

-- pg_net es como Postgres habla por HTTP. Esta disponible en el proyecto
-- pero no instalada. Crea su PROPIO esquema `net` —no deja las funciones en
-- `extensions`, al contrario que otras—, y por eso abajo se llama
-- `net.http_post` con el nombre completo: la funcion va con
-- `search_path = ''` y sin calificar no la encontraria.

-- ============================ LAS SUSCRIPCIONES ============================
--
-- Una fila por navegador, no por persona: la misma cuenta en el movil y en
-- el portatil son dos suscripciones, y las dos deben sonar.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- La URL que el navegador nos da para llegar a ese aparato. Es unica en
  -- todo el mundo, y por eso la clave es ella y no (usuario, aparato): si
  -- dos personas usan el mismo movil, la segunda releva a la primera, que es
  -- justo lo que debe pasar.
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  -- Para poder limpiar las que llevan mucho sin aceptar un envio.
  last_ok_at timestamptz
);

create index push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Solo ves las tuyas, y solo para poder contarlas ("avisos activos en este
-- dispositivo"). NO HAY POLITICA DE INSERT, UPDATE NI DELETE, igual que en
-- `notifications` (§4.15): se escribe por las dos funciones de abajo, que
-- son las unicas que saben de quien es la suscripcion. Asi nadie puede
-- apuntar un aparato ajeno a su cuenta ni borrarle los avisos a otro.
create policy push_subscriptions_select on public.push_subscriptions
  for select using (user_id = (select auth.uid()));

-- Guardar la suscripcion de ESTE navegador. Sin parametro de usuario, como
-- `mis_bloqueados()` (§12): al no recibirlo, no hay forma de apuntar a otro.
--
-- Es un upsert por `endpoint` porque el navegador puede renovar sus claves
-- sin cambiar la URL, y porque el mismo aparato puede pasar de una cuenta a
-- otra. Por eso tampoco hace falta politica de update: aqui dentro no se
-- comprueba de quien era, se reclama para quien lo pide ahora, que es quien
-- tiene el navegador en la mano.
create function public.guardar_suscripcion_push(
  p_endpoint text, p_p256dh text, p_auth text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta sesion';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = (select auth.uid()),
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        last_ok_at = null;
end $$;

-- Dejar de recibir avisos en este navegador. Solo borra si la suscripcion es
-- tuya: con el endpoint de otro —que no es un secreto— se podria dejar sordo
-- a cualquiera.
create function public.borrar_suscripcion_push(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions
   where endpoint = p_endpoint and user_id = (select auth.uid());
end $$;

grant execute on function public.guardar_suscripcion_push(text, text, text) to authenticated;
grant execute on function public.borrar_suscripcion_push(text) to authenticated;

-- ============================== EL DISPARO ==============================
--
-- La URL y el secreto viven en el vault de Supabase, no aqui: este fichero
-- va a Git (§4.11). Si no estan puestos, la funcion no hace nada y no falla
-- —asi la migracion se puede aplicar antes de configurarlos, y un despliegue
-- a medias no tumba el alta de notificaciones.
create function private.avisar_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secreto text;
begin
  -- Solo estos tres (cuatro tipos, porque un comentario puede colgar de un
  -- alta o de una lectura). Lo demas no suena.
  if new.kind not in ('mensaje', 'comment_alta', 'comment_lectura', 'contact_request') then
    return new;
  end if;

  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into v_secreto
    from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secreto is null then
    return new;
  end if;

  -- SOLO VIAJA EL ID. El servidor vuelve a leer la notificacion y compone
  -- ahi el texto; asi el cuerpo de esta llamada no lleva ni nombres ni
  -- titulos, y si la fila se borra entre medias no se manda nada.
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secreto
    ),
    body := jsonb_build_object('notification_id', new.id)
  );
  return new;
end $$;

-- AFTER y no BEFORE: si la push fallara, el aviso dentro de la aplicacion ya
-- esta guardado. El timbre es lo accesorio.
create trigger notifications_avisar_push
  after insert on public.notifications
  for each row execute function private.avisar_push();

comment on table public.push_subscriptions is
  'Un navegador suscrito a los avisos push. Se escribe solo por '
  'guardar_suscripcion_push/borrar_suscripcion_push; no tiene politicas de '
  'escritura. El envio lo hace el servidor con la clave de servicio.';
