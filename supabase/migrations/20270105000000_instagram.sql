-- Instagram: traer a Libbook las reseñas que la gente ya escribió (29-12-2026).
--
-- POR QUÉ. De 21 cuentas reales de la beta, 10 no han añadido nunca un libro
-- (§8): el cuello de botella no es el alta, es el primer libro. Quien ya
-- reseña en Instagram tiene ese trabajo hecho y no lo va a repetir a mano.
--
-- EL ORDEN DEL PLAN SE INVIRTIÓ LA NOCHE DEL 29-12-2026, y conviene saber
-- por qué antes de leer esto. El plan original colgaba de un webhook: la
-- persona mencionaba a @libbook_app y Meta nos avisaba. Probado contra la
-- cuenta real, Meta NO entrega ningún evento de producción mientras la app
-- no esté publicada —"incluidos aquellos de los administradores,
-- desarrolladores o evaluadores"—, y publicar exige App Review, que a su vez
-- exige un vídeo de la funcionalidad ya construida. El webhook no puede ser
-- el camino para empezar.
--
-- Lo que SÍ quedó demostrado esa noche, con llamadas reales: con el token de
-- una cuenta conectada se leen sus publicaciones, su texto, su imagen, su
-- enlace y su fecha. Así que la vía principal es IMPORTAR EL HISTORIAL: el
-- usuario conecta su cuenta una vez y Libbook le propone las fichas. Menos
-- pasos para él que comentar publicación por publicación, y no depende de que
-- Meta entregue nada. El webhook queda para capturar reseñas nuevas el día
-- que la app esté publicada.
--
-- POR ESO LA TABLA SE LLAMA `instagram_posts` Y NO `instagram_mentions`:
-- lo que se encola es una publicación candidata, venga de la importación o
-- de una mención. `origen` dice por dónde entró.
--
-- NINGUNA POLÍTICA EXISTENTE CAMBIA. Son dos tablas nuevas y tres columnas en
-- `profiles`; no se tocan `can_view`, `user_books`, `reading_sessions` ni las
-- vistas del feed. La matriz de permisos no se mueve.


-- ------------------------------------------------------------------ perfil
--
-- Qué cuenta de Instagram es suya. Va en `profiles` y no en la tabla del
-- token porque esto es lo VISIBLE —"conectado como @fulano"— y el token no
-- se enseña jamás.
--
-- `instagram_user_id` es lo que de verdad identifica la cuenta: el nombre de
-- usuario se cambia en Instagram cuando a uno le apetece, el id no. Lo que se
-- pinta es el nombre; con lo que se cruza es el id.
alter table public.profiles
  add column instagram_username    text,
  add column instagram_user_id     text,
  add column instagram_verified_at timestamptz;

-- Una cuenta de Instagram pertenece a UNA cuenta de Libbook. Sin esto, dos
-- personas podrían reclamar el mismo @usuario y repartirse sus reseñas.
-- Parcial, porque casi todas las filas lo tienen a NULL y dos NULL no chocan.
create unique index profiles_instagram_user_id
  on public.profiles (instagram_user_id)
  where instagram_user_id is not null;

comment on column public.profiles.instagram_user_id is
  'Identificador de la cuenta de Instagram vinculada. Es lo estable: el nombre de usuario cambia, el id no. Lo escribe el servidor al vincular, nunca la aplicación.';
comment on column public.profiles.instagram_verified_at is
  'Cuándo se vinculó la cuenta. NULL = no consta vinculación.';

-- INMUTABLE DESDE LA APLICACIÓN, y aquí no es una precaución teórica.
-- `profiles_update` deja al dueño escribir su propio perfil, y RLS no sabe
-- distinguir columnas (§4.20): sin este trigger, cualquiera podría ponerse el
-- @usuario de otro y quedarse con sus publicaciones. Es el patrón de
-- `alta_redundante` (§4.18), `terms_accepted_at` e `is_test` (§9).
create function private.profiles_instagram_inmutable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Con auth.uid() nulo se deja pasar: así escribe el cliente de servicio,
  -- que es quien vincula la cuenta tras hablar con Meta. No es un agujero,
  -- porque la clave de servicio no llega nunca al navegador (§4.11).
  if (select auth.uid()) is not null then
    new.instagram_username    := old.instagram_username;
    new.instagram_user_id     := old.instagram_user_id;
    new.instagram_verified_at := old.instagram_verified_at;
  end if;
  return new;
end $$;

create trigger profiles_instagram_inmutable
  before update on public.profiles
  for each row execute function private.profiles_instagram_inmutable();


-- ------------------------------------------------------------------ token
--
-- LA TABLA MÁS SENSIBLE DEL PROYECTO DESPUÉS DE NINGUNA: aquí vive un token
-- con el que se puede leer la cuenta de Instagram de una persona. Por eso NO
-- TIENE NI UNA SOLA POLÍTICA, ni siquiera de lectura para el dueño: el
-- usuario no necesita ver su token, necesita saber que está conectado, y eso
-- se lo dice `profiles.instagram_username`.
--
-- Es el patrón de `notifications` (§4.15) y `push_subscriptions` llevado un
-- paso más allá: allí el dueño al menos podía leer lo suyo. Aquí no hace
-- falta, así que no se concede.
create table public.instagram_connections (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  ig_user_id       text not null unique,
  username         text not null,
  access_token     text not null,
  -- Los tokens de Instagram caducan (60 días los largos). Guardarlo permite
  -- avisar antes de que deje de funcionar en silencio.
  token_expires_at timestamptz,
  -- Hasta dónde se leyó la última vez, para no recorrer el historial entero
  -- en cada sincronización.
  last_sync_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

alter table public.instagram_connections enable row level security;

-- Sin políticas: con RLS activada y ninguna política, nadie lee ni escribe
-- desde la API. El `revoke` es el segundo cerrojo, porque en este proyecto
-- los privilegios de tabla son explícitos y no se heredan (§9).
revoke all on public.instagram_connections from anon, authenticated;
grant select, insert, update, delete on public.instagram_connections to service_role;

comment on table public.instagram_connections is
  'Token de acceso a Instagram de cada usuario. Sin políticas RLS a propósito: solo lo lee el servidor con la clave de servicio. El usuario sabe que está conectado por profiles.instagram_username.';


-- -------------------------------------------------------------- la cola
--
-- Una publicación de Instagram candidata a convertirse en ficha. NADA ENTRA
-- EN LA BIBLIOTECA DE NADIE SIN QUE ESA PERSONA LO CONFIRME EN PANTALLA: un
-- modelo leyendo texto libre se equivoca, y §6 dice que un LLM no es fuente
-- de datos bibliográficos.
create table public.instagram_posts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  ig_media_id  text not null,
  -- El dueño de la publicación. Con la importación es siempre el propio
  -- usuario; con una mención en publicación ajena, no tiene por qué.
  ig_username  text not null,
  origen       text not null
    check (origen in ('importacion', 'mencion_caption', 'mencion_comentario')),
  -- El texto de la reseña. Es lo único que de verdad importa de todo esto.
  caption      text,
  media_url    text,
  -- El enlace a la publicación original. El plan daba por imposible tenerlo;
  -- se comprobó el 29-12-2026 que Meta sí lo devuelve.
  permalink    text,
  posted_at    timestamptz,
  estado       text not null default 'pendiente'
    check (estado in ('pendiente', 'descartado', 'importado')),
  -- Lo que el modelo sacó del texto: título, autor, valoración. Va en jsonb
  -- porque es propuesta, no dato: se enseña para que el usuario lo corrija.
  extraido     jsonb,
  -- La obra que acabó creándose, si se confirmó. `set null` y no `cascade`:
  -- borrar un libro de la biblioteca no debe borrar el registro de que esa
  -- publicación ya se revisó, o volvería a proponerse en la siguiente vuelta.
  work_id      uuid references public.works (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- La misma publicación no se encola dos veces, aunque se sincronice cien
  -- veces o llegue además por una mención.
  constraint instagram_posts_unico unique (user_id, ig_media_id)
);

create index instagram_posts_pendientes
  on public.instagram_posts (user_id, posted_at desc)
  where estado = 'pendiente';

alter table public.instagram_posts enable row level security;

-- SOLO SE LEE LO PROPIO, y solo se lee. No hay política de insert, update ni
-- delete: si la hubiera, cualquiera podría inventarse publicaciones ajenas o
-- reescribir el texto de las suyas después de que el modelo lo leyera.
-- Escribe el servidor con la clave de servicio, que es quien habla con Meta.
create policy instagram_posts_select on public.instagram_posts
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.instagram_posts from anon;
grant select on public.instagram_posts to authenticated;
grant select, insert, update, delete on public.instagram_posts to service_role;

comment on table public.instagram_posts is
  'Publicaciones de Instagram pendientes de revisar. Solo política de SELECT (lo propio): lo escribe el servidor con la clave de servicio.';


-- Descartar una publicación. Va por función y no por política de update por
-- lo mismo que `marcar_conversacion_leida` (§4.20): con una política, el
-- `with check` tendría que impedir que se tocara `caption` o `extraido`, y
-- eso no se puede expresar en RLS —una política decide qué FILAS, no qué
-- columnas—. Esta escribe una sola y solo sobre lo propio.
create function public.instagram_descartar(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.instagram_posts
     set estado = 'descartado', updated_at = now()
   where id = p_id
     and user_id = (select auth.uid())
     and estado = 'pendiente';
$$;

revoke execute on function public.instagram_descartar(uuid) from public, anon;
grant execute on function public.instagram_descartar(uuid) to authenticated;

comment on function public.instagram_descartar(uuid) is
  'Descarta una publicación propia pendiente. security definer para no abrir un UPDATE sobre instagram_posts, que dejaría reescribir el texto ya leído.';
