-- La notificación de un comentario sabe en qué evento fue (15-12-2026).
--
-- EL PROBLEMA. Un comentario avisa a dos clases de persona (migración del
-- 15-12-2026): al dueño del evento y a quien ya había comentado ahí. Para el
-- dueño el aviso funcionaba, porque lleva a /libros/<obra> y ahí está
-- "Comentarios de tus contactos", que es su hilo. Para el segundo no llevaba a
-- ninguna parte: el hilo vive en el muro de OTRA persona, así que en su propia
-- ficha de ese libro no está. Y si ni siquiera tiene el libro, aterrizaba en
-- una ficha que no menciona nada de lo que le acababan de decir.
--
-- POR QUÉ NO ESTABA YA. La tabla se creó a propósito sin referencia al evento:
-- "una lectura o un alta se borran, y una notificación huérfana apuntando a
-- nada no serviría para nada". El motivo sigue siendo bueno, así que no se
-- tira: las dos columnas van con `on delete set null`. Si el evento
-- desaparece, la notificación sobrevive, se sigue leyendo con la obra y el
-- actor —que es como se componía la frase antes de esto— y lo único que pierde
-- es el enlace. Una notificación nunca queda huérfana ni se borra sola.
--
-- DOS COLUMNAS Y NO UNA. El evento es un alta o una lectura, y cada una vive en
-- su tabla: una sola columna polimórfica no podría tener clave ajena, y sin
-- clave ajena no hay `on delete set null` que valga. El `kind` ya dice cuál de
-- las dos mirar, pero que cada una tenga la suya es lo que deja que la base
-- mantenga la integridad en lugar de confiarla al código.
--
-- PRIVACIDAD (CLAUDE.md §4). Esto NO copia contenido (§4.9): un uuid no es
-- texto de nadie, es la identidad del hecho que la notificación ya describe,
-- igual que `work_id`. Y no abre ninguna puerta: para leer ese evento hay que
-- pasar por feed_altas / feed_lecturas, que son security_invoker, o por las
-- políticas de comment_altas / comment_lecturas, que vuelven a comprobar que
-- está en tu feed. Tener el uuid no autoriza a nada; la pantalla del hilo lo
-- vuelve a preguntar.
--
-- Sin políticas nuevas: la tabla sigue sin política de insert (solo escriben
-- los triggers, que son security definer) y se sigue viendo solo lo propio.
-- La política de update ya dejaba al dueño reescribir su propia fila —también
-- `work_id`, desde el primer día—; poder falsear ahí el evento no da acceso a
-- él, por lo mismo del párrafo de arriba.

alter table public.notifications
  add column alta_id    uuid references public.user_books (id)       on delete set null,
  add column lectura_id uuid references public.reading_sessions (id) on delete set null;

comment on column public.notifications.alta_id is
  'El alta en la que se comentó, para poder llevar al hilo. Null si no aplica o si el evento se borró.';
comment on column public.notifications.lectura_id is
  'La lectura en la que se comentó, para poder llevar al hilo. Null si no aplica o si el evento se borró.';

-- Solo lo usan los avisos de comentario. En los de reacción no hace falta:
-- quien recibe una reacción es SIEMPRE el dueño del evento, y para él la ficha
-- de su libro ya es el sitio donde la ve y donde responde. No se toca lo que
-- funciona.

-- ---------------------------------------------------------------------
-- private.notificar: dos parámetros más
--
-- Se borra y se recrea, como la vez anterior: añadir parámetros con valor por
-- defecto crea una sobrecarga en vez de sustituir, y las llamadas con menos
-- argumentos quedarían ambiguas entre las dos firmas. Las funciones de trigger
-- que llaman con cuatro o cinco argumentos siguen valiendo, porque los nuevos
-- tienen default.
-- ---------------------------------------------------------------------
drop function if exists private.notificar(uuid, uuid, public.notification_kind, uuid, public.reaction_kind);

create function private.notificar(
  p_user_id    uuid,
  p_actor_id   uuid,
  p_kind       public.notification_kind,
  p_work_id    uuid default null,
  p_reaction   public.reaction_kind default null,
  p_alta_id    uuid default null,
  p_lectura_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Avisarse a uno mismo no tiene sentido, y un bloqueo en cualquier
  -- sentido corta la relación entera (CLAUDE.md §4.7).
  if p_user_id is null or p_actor_id is null or p_user_id = p_actor_id then
    return;
  end if;
  if private.is_blocked_between(p_user_id, p_actor_id) then
    return;
  end if;

  if p_work_id is null then
    insert into public.notifications (user_id, actor_id, kind, reaction_kind, alta_id, lectura_id)
    values (p_user_id, p_actor_id, p_kind, p_reaction, p_alta_id, p_lectura_id)
    on conflict (user_id, actor_id, kind) where work_id is null
      do update set created_at = now(), read_at = null,
                    reaction_kind = excluded.reaction_kind,
                    alta_id = excluded.alta_id,
                    lectura_id = excluded.lectura_id;
  else
    insert into public.notifications (user_id, actor_id, kind, work_id, reaction_kind, alta_id, lectura_id)
    values (p_user_id, p_actor_id, p_kind, p_work_id, p_reaction, p_alta_id, p_lectura_id)
    on conflict (user_id, actor_id, kind, work_id) where work_id is not null
      -- El índice único junta en una sola fila los avisos del mismo tipo sobre
      -- la misma obra (CLAUDE.md §4.13), así que si la misma persona comenta
      -- en dos hilos distintos del mismo libro, el aviso pasa a señalar el
      -- último. Es lo coherente: la fecha también es la del último.
      do update set created_at = now(), read_at = null,
                    reaction_kind = excluded.reaction_kind,
                    alta_id = excluded.alta_id,
                    lectura_id = excluded.lectura_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Los dos triggers de comentario pasan ahora el evento
-- ---------------------------------------------------------------------
create or replace function private.tg_notificar_comentario_alta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid; v_otro uuid;
begin
  select ub.user_id, ub.work_id into v_owner, v_work
  from public.user_books ub where ub.id = new.event_id;

  perform private.notificar(v_owner, new.author_id, 'comment_alta', v_work,
                            null, new.event_id, null);

  -- Y a quien ya había comentado ahí, que está en la conversación. Este es
  -- justo el que no tenía a dónde ir: el hilo no está en su biblioteca.
  for v_otro in
    select distinct c.author_id from public.comment_altas c
    where c.event_id = new.event_id
      and c.author_id <> new.author_id
      and c.author_id <> v_owner
  loop
    perform private.notificar(v_otro, new.author_id, 'comment_alta', v_work,
                              null, new.event_id, null);
  end loop;

  return null;
end;
$$;

create or replace function private.tg_notificar_comentario_lectura() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_work uuid; v_otro uuid;
begin
  select rs.user_id, ub.work_id into v_owner, v_work
  from public.reading_sessions rs
  join public.user_books ub on ub.id = rs.user_book_id
  where rs.id = new.event_id;

  perform private.notificar(v_owner, new.author_id, 'comment_lectura', v_work,
                            null, null, new.event_id);

  for v_otro in
    select distinct c.author_id from public.comment_lecturas c
    where c.event_id = new.event_id
      and c.author_id <> new.author_id
      and c.author_id <> v_owner
  loop
    perform private.notificar(v_otro, new.author_id, 'comment_lectura', v_work,
                              null, null, new.event_id);
  end loop;

  return null;
end;
$$;
