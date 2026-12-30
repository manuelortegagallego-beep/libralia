-- La cola deja de ser "de Instagram" (30-12-2026).
--
-- POR QUÉ. Hasta hoy, una ficha propuesta solo podía venir de una publicación
-- de Instagram. Desde hoy puede venir también de una frase que la persona
-- escribe o DICTA ("he leído el quijote de cervantes, le doy 4 estrellas…"),
-- que es lo que ataca el cuello de botella medido de la beta: de 20 cuentas
-- reales, 10 no han añadido nunca un libro (§8). Instagram sirve a quien ya
-- reseña allí; esto sirve a todos los demás.
--
-- SE RENOMBRA AHORA PORQUE HOY SALE GRATIS: la tabla se creó ayer, está vacía
-- y vive en una rama sin mezclar. Dentro de un mes, con filas de gente real y
-- código que la nombra por todas partes, no.
--
-- NINGUNA POLÍTICA CAMBIA, y la matriz de permisos no se mueve. La tabla
-- sigue sin políticas de escritura —solo se lee lo propio— y lo que escribe
-- sigue siendo el servidor. Esto es un renombrado y dos columnas.


-- ------------------------------------------------------------------- tabla
alter table public.instagram_posts rename to fichas_propuestas;

alter table public.fichas_propuestas
  rename constraint instagram_posts_unico to fichas_propuestas_unico;

alter index instagram_posts_pendientes rename to fichas_propuestas_pendientes;

alter policy instagram_posts_select on public.fichas_propuestas
  rename to fichas_propuestas_select;


-- ---------------------------------------------------------------- columnas
--
-- Un dictado no tiene ni publicación ni cuenta de Instagram detrás.
--
-- EL `unique (user_id, ig_media_id)` SIGUE VALIENDO TAL CUAL y no hace falta
-- hacerlo parcial: en PostgreSQL dos NULL no chocan en un índice único, que
-- es el mismo motivo por el que `notifications` necesita dos índices parciales
-- (§4.15) y por el que `profiles_instagram_user_id` lo es. Aquí juega a favor:
-- cada ficha dictada tiene `ig_media_id` nulo y por tanto no choca con nadie,
-- mientras que las de Instagram se siguen sin poder encolar dos veces.
alter table public.fichas_propuestas
  alter column ig_media_id drop not null,
  alter column ig_username drop not null;

-- El texto que la persona escribió o dictó. SEPARADO de `caption`, que es el
-- texto de Instagram: mezclarlos borraría de dónde vino cada ficha, que es
-- justo lo que hay que poder mirar cuando el modelo se equivoca.
--
-- NO HAY AUDIO EN NINGUNA PARTE, ni aquí ni en ningún sitio: el dictado lo
-- transcribe el teclado del propio teléfono y la aplicación recibe texto. Es
-- el modelo de WhatsApp al dictar, no el de mandar una nota de voz.
alter table public.fichas_propuestas
  add column texto_original text;

alter table public.fichas_propuestas
  drop constraint instagram_posts_origen_check;

alter table public.fichas_propuestas
  add constraint fichas_propuestas_origen_check
  check (origen in ('importacion', 'mencion_caption', 'mencion_comentario', 'dictado'));

comment on table public.fichas_propuestas is
  'Fichas de libro propuestas y pendientes de revisar, vengan de Instagram o de un texto que escribió la persona. Solo política de SELECT (lo propio): lo escribe el servidor.';
comment on column public.fichas_propuestas.texto_original is
  'Lo que la persona escribió o dictó, cuando origen = dictado. Nunca audio: el teclado del móvil transcribe en el aparato.';
comment on column public.fichas_propuestas.ig_media_id is
  'Nulo en las fichas dictadas. Dos nulos no chocan en el unique, así que no estorban a la deduplicación de Instagram.';


-- ----------------------------------------------------------------- funciones
--
-- Las tres van por función y no por política de UPDATE por lo mismo que ya
-- decía `instagram_descartar`, y que sigue valiendo: con una política, el
-- `with check` tendría que impedir que se tocaran `caption` o `texto_original`
-- —el texto que el modelo leyó— y eso NO SE PUEDE EXPRESAR EN RLS: una
-- política decide qué FILAS, no qué columnas (§4.20). Cada una escribe lo
-- justo y solo sobre lo propio.

drop function if exists public.instagram_descartar(uuid);

create function public.ficha_descartar(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.fichas_propuestas
     set estado = 'descartado', updated_at = now()
   where id = p_id
     and user_id = (select auth.uid())
     and estado = 'pendiente';
$$;

-- Devolver a pendiente algo descartado.
--
-- ARREGLA UN FALLO CONOCIDO, no es un adorno: hasta hoy lo descartado no se
-- podía recuperar desde la aplicación, y el 30-12-2026 eso se llevó por
-- delante las 45 primeras publicaciones de la prueba —entraron descartadas
-- por un fallo del importador y no había forma de rescatarlas—. Un botón de
-- borrar sin vuelta atrás sobre algo que el usuario no ha llegado a ver es
-- una trampa.
create function public.ficha_recuperar(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.fichas_propuestas
     set estado = 'pendiente', updated_at = now()
   where id = p_id
     and user_id = (select auth.uid())
     and estado = 'descartado';
$$;

-- Corregir la propuesta antes de aprobarla.
--
-- ESTO ES LO QUE FALTABA Y POR LO QUE EXISTE ESTA MIGRACIÓN TANTO COMO POR EL
-- RENOMBRADO. El modelo se equivoca con los títulos, y hasta hoy un título mal
-- extraído no tenía arreglo: al aprobar se buscaba en Google Books tal cual y,
-- si no aparecía, se soltaba a la persona en el buscador sin más.
--
-- ESCRIBE SOBRE `extraido`, NUNCA SOBRE EL TEXTO ORIGINAL. Lo que el modelo
-- leyó se queda como estaba: es la prueba de dónde salió la ficha, y dejar
-- reescribirlo convertiría un error del modelo en un recuerdo falso.
--
-- Se pasan los cuatro campos siempre, también los que no cambian, porque
-- `jsonb_build_object` reconstruye el objeto entero. `spoilers` y `anio` se
-- conservan del original: no se editan en pantalla y perderlos sería un
-- efecto secundario silencioso.
create function public.ficha_editar(
  p_id         uuid,
  p_titulo     text,
  p_autor      text,
  p_valoracion numeric,
  p_resena     text
) returns void
language sql security definer set search_path = '' as $$
  update public.fichas_propuestas
     set extraido = coalesce(extraido, '{}'::jsonb) || jsonb_build_object(
           'esResena',   true,
           'titulo',     nullif(btrim(p_titulo), ''),
           'autor',      nullif(btrim(p_autor), ''),
           'valoracion', p_valoracion,
           'resena',     nullif(btrim(p_resena), '')
         ),
         updated_at = now()
   where id = p_id
     and user_id = (select auth.uid())
     and estado = 'pendiente';
$$;

revoke execute on function public.ficha_descartar(uuid) from public, anon;
revoke execute on function public.ficha_recuperar(uuid) from public, anon;
revoke execute on function public.ficha_editar(uuid, text, text, numeric, text) from public, anon;
grant execute on function public.ficha_descartar(uuid) to authenticated;
grant execute on function public.ficha_recuperar(uuid) to authenticated;
grant execute on function public.ficha_editar(uuid, text, text, numeric, text) to authenticated;

comment on function public.ficha_descartar(uuid) is
  'Descarta una ficha propia pendiente. security definer para no abrir un UPDATE sobre la tabla, que dejaría reescribir el texto ya leído.';
comment on function public.ficha_recuperar(uuid) is
  'Devuelve a pendiente una ficha propia descartada.';
comment on function public.ficha_editar(uuid, text, text, numeric, text) is
  'Corrige la propuesta del modelo antes de aprobarla. Escribe solo sobre extraido; el texto original nunca se toca.';
