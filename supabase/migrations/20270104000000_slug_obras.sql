-- Un enlace de libro que se pueda leer (29-12-2026, CLAUDE.md §12).
--
-- Hasta hoy la ficha de un libro vivía en `/libros/<uuid>`, y ese es el
-- enlace que la gente reenvía por WhatsApp desde "Compartir libro". Una
-- ristra de 36 caracteres al azar no dice qué libro es antes de abrirlo, ni
-- en el chat ni en la barra del navegador.
--
-- POR QUÉ UNA COLUMNA Y NO CALCULARLO AL VUELO. Sin columna no hay índice:
-- resolver `/libros/patria` obligaría a normalizar los títulos de las 621
-- obras en cada petición. Con columna e índice único es una igualdad.
--
-- POR QUÉ LO ESCRIBE UN TRIGGER Y NO LA APP. Hay cuatro caminos de alta de
-- `works` —catálogo por título, catálogo por ISBN, alta manual y el script
-- de siembra— y acordarse en cada uno es acordarse de olvidarse en el
-- siguiente. Es el mismo motivo por el que `shared_to_feed` cuelga de un
-- trigger (§4.5) y por el que lo hace `terms_accepted_at` (§9).
--
-- QUÉ NO CAMBIA. `works_select` es `using (true)` porque esto es catálogo,
-- no datos de nadie: NINGUNA POLÍTICA CAMBIA y la matriz de permisos no se
-- mueve. Y no hace falta trigger de inmutabilidad, al revés que con
-- `alta_redundante` (§4.18): `works` no tiene política de UPDATE y
-- `authenticated` no tiene el grant, así que la puerta ya estaba cerrada por
-- dos sitios (el mismo razonamiento que `categories_reviewed_at`, §9).

alter table public.works add column slug text;

-- NULL no choca con NULL en un índice único de PostgreSQL, así que las obras
-- que se queden sin slug (abajo) no se estorban entre sí.
create unique index works_slug_key on public.works (slug);

-- El slug de un título.
--
-- CORTA POR EL SUBTÍTULO ANTES DE RECORTAR POR LONGITUD, y eso es lo que lo
-- hace legible: Google guarda el título entero con subtítulo y colección, así
-- que "Neurociencia para educadores: Todo lo que los educadores siempre han
-- querido saber..." son 187 caracteres. Medido sobre las 558 obras de
-- catálogo: cortando por el subtítulo, el tope de longitud deja de importar
-- —40, 50 y 60 dan el mismo resultado— y la mediana queda en 19 caracteres.
-- El tope de 60 se queda como red de seguridad para el día que entre un
-- título largo sin un solo signo de puntuación.
--
-- Los acentos se quitan con `translate` y no con `unaccent`, que es una
-- extensión que este proyecto no tiene instalada (§2: evitar dependencias
-- nuevas sin motivo claro).
create or replace function private.slug_de_titulo(t text)
returns text
language sql
immutable
as $$
  select nullif(
    -- 4. recorta a 60 sin partir una palabra por la mitad
    regexp_replace(
      left(
        -- 3. fuera los guiones de los extremos
        trim(both '-' from
          -- 2. todo lo que no sea letra o número pasa a ser un guion
          regexp_replace(
            translate(
              lower(
                -- 1. corta en el primer separador de subtítulo o colección
                regexp_replace(t, '(.{3,}?)(: | / | \| | - | \().*', '\1')
              ),
              'áéíóúüñàèìòùâêîôûäëïöçãõ',
              'aeiouunaeiouaeiouaeiocao'
            ),
            '[^a-z0-9]+', '-', 'g'
          )
        ),
        60
      ),
      '-[^-]*$', ''
    ),
    ''
  );
$$;

-- El primer slug libre a partir de un título, desambiguando con el id.
--
-- EL SUFIJO SALE DEL UUID Y NO DE UN CONTADOR (`-2`, `-3`), a propósito: un
-- contador obliga a leer cuántos hay y dos altas simultáneas del mismo título
-- se pelearían por el mismo número. El uuid ya está decidido cuando corre el
-- trigger, así que el sufijo es determinista y no hay carrera.
create or replace function private.slug_libre(t text, id uuid)
returns text
language plpgsql
stable
as $$
declare
  base text := coalesce(private.slug_de_titulo(t), 'libro');
  limpio text := replace(id::text, '-', '');
  intento text;
begin
  foreach intento in array array[base, base || '-' || left(limpio, 6), base || '-' || left(limpio, 12), limpio]
  loop
    if not exists (select 1 from public.works where slug = intento) then
      return intento;
    end if;
  end loop;
  return limpio;
end;
$$;

-- LAS ALTAS MANUALES SIN VERIFICAR SE QUEDAN SIN SLUG, y no es un descuido.
-- `search_works` ya las esconde de todo el mundo salvo de quien las creó
-- (20261215000000), así que hoy hace falta conocer su uuid para llegar a su
-- ficha. Darles un slug las volvería adivinables por el título, y eso es un
-- cambio de exposición que nadie ha pedido. Siguen sirviéndose por uuid.
-- Si alguna se verifica a mano en Studio, el trigger también salta en UPDATE
-- y entonces sí le pone el suyo.
create or replace function private.works_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null and not (new.data_source = 'user' and new.verified is not true) then
    new.slug := private.slug_libre(coalesce(new.title_es, new.original_title), new.id);
  end if;
  return new;
end;
$$;

create trigger works_slug
before insert or update on public.works
for each row execute function private.works_slug();

-- Las que ya estaban. En orden determinista (la más antigua se queda el slug
-- limpio y las repetidas se llevan el sufijo), de una en una porque cada una
-- tiene que ver las anteriores ya escritas.
do $$
declare
  o record;
begin
  for o in
    select id, coalesce(title_es, original_title) as t
    from public.works
    where slug is null
      and not (data_source = 'user' and verified is not true)
    order by created_at, id
  loop
    update public.works set slug = private.slug_libre(o.t, o.id) where id = o.id;
  end loop;
end;
$$;
