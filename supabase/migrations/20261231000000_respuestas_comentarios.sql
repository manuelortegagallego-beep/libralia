-- Respuestas a los comentarios de Actividad (20-12-2026).
--
-- QUÉ AÑADE. Un comentario puede colgar de otro: `parent_id`. Así una
-- conversación se lee como un hilo y no como una lista plana en la que no se
-- sabe a quién contesta cada cual.
--
-- NO CAMBIA NINGUNA POLÍTICA, Y ESO NO ES UN DESCUIDO.
--
-- Se fue a mirar si "contestar a un desconocido" exigía abrir algo, y resulta
-- que YA ESTABA PERMITIDO desde el 15-12-2026. `comment_altas_insert` solo
-- exige dos cosas:
--
--     author_id = auth.uid()
--     and (private.feed_alta_visible(event_id) or private.alta_propia(event_id))
--
-- ...y NUNCA mira quién escribió los comentarios anteriores. Es la regla de
-- CLAUDE.md §4.16 escrita en su momento: comentar es un acto público dentro
-- del círculo del autor DEL EVENTO, no del círculo de cada comentarista. Si
-- ves el evento, ves todos sus comentarios y puedes escribir en él, venga de
-- quien venga lo que hay escrito.
--
-- Una respuesta es un comentario más sobre el mismo evento. Lo único que
-- añade `parent_id` es a qué otro comentario se refiere, y eso no es un
-- permiso. La matriz de permisos NO se mueve: ni una política, ni una vista,
-- ni `can_view`.
--
-- UN SOLO NIVEL, Y LO SUJETA LA BASE. A 390 px un hilo anidado sin límite se
-- queda sin ancho al tercer nivel. La interfaz manda siempre el id del padre
-- de primer nivel, pero eso es la interfaz: la regla va aquí, porque la
-- validación del formulario no es autorización (§10). Como un `check` no
-- puede consultar otra fila, va en un trigger `before insert`.
--
-- EL PADRE TIENE QUE SER DEL MISMO EVENTO, y esto sí roza la privacidad: sin
-- comprobarlo se podría colgar una respuesta de un comentario de OTRO evento,
-- y entonces aparecería dentro de una conversación que su autor no eligió. No
-- se escaparía de `comentarios_de_eventos` —que filtra por evento— pero sí
-- ensuciaría el hilo ajeno. El mismo trigger lo rechaza.
--
-- BORRAR EL PADRE SE LLEVA LAS RESPUESTAS (`on delete cascade`). Lo contrario
-- dejaría respuestas colgando de algo que ya no está, sin forma de saber a
-- qué contestaban. El autor de un comentario ya podía borrar el suyo y el
-- dueño del evento cualquiera del suyo (§4.16): eso no cambia.
--
--   EFECTO QUE CONVIENE SABER, y es deliberado: el autor de un comentario
--   puede así retirar, indirectamente, las respuestas que le hayan dejado.
--   Por la vía normal no podría (la política de delete solo le deja borrar
--   lo suyo), y el `cascade` corre por debajo de RLS. Se acepta porque la
--   alternativa es peor: o quedan respuestas sin pregunta, o hay que
--   inventar una lápida ("comentario borrado") que el resto de la app no
--   tiene. Quien abre una conversación puede cerrarla; lo que no puede es
--   borrar una respuesta y dejar la suya, que es lo que de verdad sería
--   desleal.

-- ---------------------------------------------------------------------
-- La columna
-- ---------------------------------------------------------------------
alter table public.comment_altas
  add column parent_id uuid references public.comment_altas (id) on delete cascade;

alter table public.comment_lecturas
  add column parent_id uuid references public.comment_lecturas (id) on delete cascade;

create index comment_altas_padre    on public.comment_altas (parent_id)
  where parent_id is not null;
create index comment_lecturas_padre on public.comment_lecturas (parent_id)
  where parent_id is not null;

-- ---------------------------------------------------------------------
-- Un solo nivel, y el padre del mismo evento
--
-- security definer porque tiene que poder leer la fila del padre sin pasar
-- por la RLS de la tabla: quien responde puede no ser el autor del padre.
-- Eso no abre nada — solo lee `parent_id` y `event_id` de una fila que quien
-- escribe ya está viendo en pantalla (la política de select se la enseña).
-- ---------------------------------------------------------------------
create function private.tg_comentario_un_nivel() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_padre_de_padre uuid;
  v_evento_padre   uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  if tg_table_name = 'comment_altas' then
    select c.parent_id, c.event_id into v_padre_de_padre, v_evento_padre
    from public.comment_altas c where c.id = new.parent_id;
  else
    select c.parent_id, c.event_id into v_padre_de_padre, v_evento_padre
    from public.comment_lecturas c where c.id = new.parent_id;
  end if;

  if v_evento_padre is null then
    raise exception 'El comentario al que respondes ya no existe';
  end if;
  if v_evento_padre <> new.event_id then
    raise exception 'No se puede responder a un comentario de otro evento';
  end if;
  if v_padre_de_padre is not null then
    raise exception 'Las respuestas no se anidan: responde al comentario original';
  end if;

  return new;
end;
$$;

create trigger comment_altas_un_nivel
  before insert on public.comment_altas
  for each row execute function private.tg_comentario_un_nivel();

create trigger comment_lecturas_un_nivel
  before insert on public.comment_lecturas
  for each row execute function private.tg_comentario_un_nivel();

-- ---------------------------------------------------------------------
-- `comentarios_de_eventos` devuelve ahora el padre
--
-- Hay que BORRARLA Y RECREARLA, no `create or replace`: cambia el tipo de
-- retorno y Postgres no lo admite en un replace. Mismo cuidado que con
-- `private.notificar` el 15-12-2026.
--
-- Por lo demás es idéntica: mismos filtros, mismos límites, mismo
-- security definer acotado (§4.16). Solo se añade una columna a la salida.
-- ---------------------------------------------------------------------
drop function public.comentarios_de_eventos(uuid[], uuid[]);

create function public.comentarios_de_eventos(p_altas uuid[], p_lecturas uuid[])
returns table (
  fuente       text,
  event_id     uuid,
  comment_id   uuid,
  parent_id    uuid,
  body         text,
  spoiler      boolean,
  created_at   timestamptz,
  author_id    uuid,
  username     text,
  display_name text
)
language sql stable security definer set search_path = '' as $$
  select 'alta'::text, c.event_id, c.id, c.parent_id, c.body, c.spoiler, c.created_at,
         c.author_id, p.username, p.display_name
  from public.comment_altas c
  join public.profiles p on p.id = c.author_id
  where c.event_id = any (coalesce(p_altas, '{}'::uuid[]))
    and (private.feed_alta_visible(c.event_id) or private.alta_propia(c.event_id))
    and not private.is_blocked_between(c.author_id, (select auth.uid()))
  union all
  select 'lectura'::text, c.event_id, c.id, c.parent_id, c.body, c.spoiler, c.created_at,
         c.author_id, p.username, p.display_name
  from public.comment_lecturas c
  join public.profiles p on p.id = c.author_id
  where c.event_id = any (coalesce(p_lecturas, '{}'::uuid[]))
    and (private.feed_lectura_visible(c.event_id) or private.lectura_propia(c.event_id))
    and not private.is_blocked_between(c.author_id, (select auth.uid()));
$$;

revoke execute on function public.comentarios_de_eventos(uuid[], uuid[]) from public, anon;
grant execute on function public.comentarios_de_eventos(uuid[], uuid[]) to authenticated;

comment on function public.comentarios_de_eventos(uuid[], uuid[]) is
  'Los comentarios de unos eventos, con el nombre de quien los escribió y a qué comentario responden. security definer acotado: solo eventos que quien pregunta ve o que son suyos, solo username y display_name, y nunca con un bloqueo de por medio.';

-- ---------------------------------------------------------------------
-- EFECTO CONOCIDO, y se resuelve al pintar, no aquí.
--
-- `comentarios_de_eventos` ya filtraba por bloqueo (la línea
-- `not private.is_blocked_between(...)`, que estaba desde el 15-12). Si
-- tienes bloqueado al autor de un comentario padre, ese padre no llega — y
-- sus respuestas, de gente que no has bloqueado, sí. Quedarían colgando de
-- nada.
--
-- Se arregla en `src/lib/comentarios.ts`, descartando al montar el mapa las
-- respuestas cuyo padre no ha llegado. Va ahí y no aquí a propósito: hacerlo
-- en SQL obligaría a un self-join que volvería a mirar el bloqueo por
-- segunda vez, y esto NO es autorización — lo que el bloqueo tiene que tapar
-- (el comentario del bloqueado) ya está tapado por la base. Esto es solo no
-- enseñar una respuesta sin su pregunta.
-- ---------------------------------------------------------------------
