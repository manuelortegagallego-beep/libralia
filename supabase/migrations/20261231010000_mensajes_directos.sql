-- Mensajes directos entre contactos (20-12-2026).
--
-- Hasta hoy, dos personas que se habían encontrado en Libralia no tenían
-- forma de hablarse dentro de la app: los comentarios cuelgan de un evento y
-- se leen en el círculo entero del autor.
--
-- SOLO ENTRE CONTACTOS ACEPTADOS, decisión expresa. Dos motivos:
--
--  1. NO HACE FALTA NINGUNA EXCEPCIÓN A LA RLS DE `profiles`. Habría sido la
--     séptima función `security definer` acotada del patrón de §4.13, §4.16,
--     §4.17, §12 y §4.19; así no hay ninguna. `profiles_select` ya deja leer
--     el perfil de un contacto, así que la bandeja pinta cara y nombre por la
--     vía normal.
--  2. NO HAY MODERACIÓN (§4.16: ni la tienen los comentarios, a propósito).
--     Abrir los mensajes a desconocidos sin una vía de reporte convertiría
--     esto en el camino corto para molestar a alguien.
--
-- OJO, Y VA DICHO EN VOZ ALTA: ESTO SÍ COPIA CONTENIDO. El feed y las
-- notificaciones no lo hacen nunca (§4.9): referencian, y el texto se compone
-- al pintarlo, de modo que un bloqueo o un cambio de visibilidad dejan de
-- enseñar lo que ya no se ve. Un mensaje no puede funcionar así, porque el
-- mensaje ES el contenido: hay que guardarlo. Rompe esa simetría a la fuerza
-- y NO es precedente para nada más.
--
-- LAS CUATRO REGLAS DE COMPORTAMIENTO:
--
--  * DEJAR DE SER CONTACTOS NO BORRA EL HISTORIAL. Se sigue leyendo, pero no
--    se puede escribir. Borrarlo sería el mismo error destructivo que §4.7
--    acaba de corregir con los bloqueos el 19-12-2026: lo que se borra no se
--    recupera, y nadie pidió que se borrara.
--  * UN BLOQUEO TAPA LA CONVERSACIÓN EN LOS DOS LADOS, Y DESBLOQUEAR LA
--    DEVUELVE. Exactamente el patrón de §4.7: tapado, no borrado. Y mira los
--    dos sentidos (`is_blocked_between`), así que mientras quede un bloqueo
--    de cualquiera de los dos sigue sin verse.
--  * NO SE EDITA, SE BORRA. No hay política de update sobre `messages`, igual
--    que no la hay sobre los comentarios (§4.16): así lo que leyó el otro no
--    cambia a su espalda.
--  * CADA UNO BORRA LO SUYO. Aquí no hay "dueño del muro" que modere, como sí
--    lo hay en un evento: una conversación es de los dos.
--
-- RGPD (§9): los dos `on delete cascade` sobre `profiles` se llevan las
-- conversaciones y los mensajes al borrar la cuenta, y `messages` se añade a
-- "exportar mis datos".

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  -- PAR CANÓNICO: siempre el uuid menor en `user_a`. Así hay UNA conversación
  -- por pareja y se encuentra con una igualdad, sin buscarla en los dos
  -- sentidos; y el `unique` de abajo impide de verdad que se creen dos a la
  -- vez, que con un `or` no lo impediría nada.
  constraint conversations_orden check (user_a < user_b),
  constraint conversations_pareja unique (user_a, user_b)
);

-- Para la bandeja: las conversaciones de uno, por fecha del último mensaje.
-- Dos índices porque uno puede ser `user_a` en unas y `user_b` en otras.
create index conversations_de_a on public.conversations (user_a, last_message_at desc);
create index conversations_de_b on public.conversations (user_b, last_message_at desc);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null,
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  -- 2000 caracteres, y en la base: la validación del formulario no vale como
  -- autorización (§10). `btrim` para que no cuelen 2000 espacios.
  constraint messages_body_len check (char_length(btrim(body)) between 1 and 2000)
);

create index messages_conversacion on public.messages (conversation_id, created_at);
create index messages_sin_leer on public.messages (conversation_id)
  where read_at is null;

alter table public.conversations enable row level security;
alter table public.messages      enable row level security;

-- ---------------------------------------------------------------------
-- Helpers, al lado de `private.alta_propia` (patrón de 20261218000000)
--
-- security definer para leer `conversations`, `contacts` y `blocks` sin pasar
-- por su RLS, como todo lo que vive en `private`. No son llamables desde la
-- API.
-- ---------------------------------------------------------------------

-- ¿Es mía esta conversación y no hay bloqueo de por medio? Lo que decide QUÉ
-- SE LEE. No mira si seguís siendo contactos: el historial no se pierde.
create function private.conversacion_mia(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_id
      and (select auth.uid()) in (c.user_a, c.user_b)
      and not private.is_blocked_between(c.user_a, c.user_b)
  );
$$;

-- ¿Puedo escribir en ella? Lo anterior Y seguir siendo contactos. Separada de
-- la de arriba a propósito: es justo esa diferencia la que deja leer un
-- historial al que ya no se puede añadir nada.
create function private.puedo_escribir_conversacion(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_id
      and (select auth.uid()) in (c.user_a, c.user_b)
      and not private.is_blocked_between(c.user_a, c.user_b)
      and private.are_contacts(c.user_a, c.user_b)
  );
$$;

-- ---------------------------------------------------------------------
-- Políticas
-- ---------------------------------------------------------------------
create policy conversations_select on public.conversations for select to authenticated
  using ((select auth.uid()) in (user_a, user_b)
         and not private.is_blocked_between(user_a, user_b));

-- Para abrirla hay que ser contactos. Luego ya no hará falta para leerla.
create policy conversations_insert on public.conversations for insert to authenticated
  with check ((select auth.uid()) in (user_a, user_b)
              and not private.is_blocked_between(user_a, user_b)
              and private.are_contacts(user_a, user_b));

-- Sin update ni delete, a propósito: una conversación no se edita ni se
-- borra. `last_message_at` lo escribe un trigger `security definer`, que no
-- pasa por aquí.

create policy messages_select on public.messages for select to authenticated
  using (private.conversacion_mia(conversation_id));

create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid())
              and private.puedo_escribir_conversacion(conversation_id));

create policy messages_delete on public.messages for delete to authenticated
  using (sender_id = (select auth.uid()));

-- Sin política de update: un mensaje no se edita (§4.16). Marcar leído va por
-- `public.marcar_conversacion_leida`, abajo, justo para no tener que abrir un
-- update que dejaría al destinatario reescribir el texto ajeno.

revoke all on public.conversations, public.messages from anon;
grant select, insert         on public.conversations to authenticated;
grant select, insert, delete on public.messages      to authenticated;

-- ---------------------------------------------------------------------
-- Marcar leído
--
-- security definer, y NO una política de update. Con una política, el
-- `with check` tendría que impedir que el destinatario tocara `body`, y eso
-- no se puede expresar en RLS: una política decide QUÉ FILAS, no qué
-- columnas. Aquí la función escribe una sola columna y nada más.
--
-- Solo marca los que NO son tuyos: los propios nacen sin leer y así se
-- quedan, que es lo que deja saber al otro si los ha visto.
-- ---------------------------------------------------------------------
create function public.marcar_conversacion_leida(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.messages m
     set read_at = now()
   where m.conversation_id = p_id
     and m.sender_id <> (select auth.uid())
     and m.read_at is null
     and private.conversacion_mia(p_id);
$$;

revoke execute on function public.marcar_conversacion_leida(uuid) from public, anon;
grant execute on function public.marcar_conversacion_leida(uuid) to authenticated;

comment on function public.marcar_conversacion_leida(uuid) is
  'Marca como leídos los mensajes ajenos de una conversación propia. security definer para no abrir un update sobre messages, que dejaría reescribir el texto ajeno.';

-- ---------------------------------------------------------------------
-- La bandeja se ordena por el último mensaje
-- ---------------------------------------------------------------------
create function private.tg_mensaje_toca_conversacion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations
     set last_message_at = new.created_at
   where id = new.conversation_id;
  return null;
end;
$$;

create trigger mensaje_toca_conversacion
  after insert on public.messages
  for each row execute function private.tg_mensaje_toca_conversacion();

-- ---------------------------------------------------------------------
-- Notificación (§4.15)
--
-- Un tipo nuevo, SIN OBRA: aquí no se habla de ningún libro. El índice
-- parcial `notifications_unica_sin_obra` agrupa por (user, actor, kind), así
-- que diez mensajes seguidos de la misma persona dejan UN aviso, actualizado
-- y vuelto a marcar sin leer — que es justo lo que se quiere: el aviso dice
-- "te ha escrito", no cuántas veces.
--
-- No hace falta columna nueva para enlazar: la conversación se deduce del
-- `actor_id`, porque entre dos personas solo hay una.
--
-- Como siempre, NO COPIA EL TEXTO (§4.9). El aviso dice quién, y el mensaje
-- se lee en su sitio. Y `private.notificar` ya corta solo si hay un bloqueo.
--
-- Va en un trigger y no en la app por lo de siempre: así nace con el hecho y
-- no se olvida en ningún camino, ni se escapa una escritura hecha desde SQL.
-- ---------------------------------------------------------------------
alter type public.notification_kind add value 'mensaje';

-- El literal de arriba solo se evalúa cuando el trigger corre, no al crear la
-- función, así que añadirlo y escribirlo aquí no choca con la regla de
-- Postgres de no usar un valor de enum recién añadido en la misma
-- transacción. Mismo truco que en 20261222000000.
create function private.tg_notificar_mensaje() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_destinatario uuid;
begin
  select case when c.user_a = new.sender_id then c.user_b else c.user_a end
    into v_destinatario
  from public.conversations c where c.id = new.conversation_id;

  perform private.notificar(v_destinatario, new.sender_id, 'mensaje');
  return null;
end;
$$;

create trigger notificar_mensaje
  after insert on public.messages
  for each row execute function private.tg_notificar_mensaje();

-- ---------------------------------------------------------------------
-- NO SE AÑADE CONTADOR EN LA BARRA INFERIOR, por lo mismo que en §4.15:
-- obligaría a una consulta de conteo en todas las pantallas. El punto morado
-- de la bandeja y el aviso en Notificaciones ya distinguen lo nuevo.
--
-- NINGUNA POLÍTICA EXISTENTE CAMBIA. No se ha tocado `profiles`, `contacts`,
-- `blocks`, `user_books`, `reading_sessions` ni las vistas del feed: esto son
-- dos tablas nuevas que se apoyan en los helpers que ya había.
-- ---------------------------------------------------------------------
