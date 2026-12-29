-- Tres fallos de `private.slug_de_titulo`, vistos en los datos (29-12-2026).
--
-- La migración anterior (20270104000000) rellenó los 558 slugs y al leerlos
-- salieron tres cosas mal. Se corrigen aquí y se RECALCULAN TODOS, que se
-- puede hacer sin romper nada porque la columna todavía no la usa la
-- aplicación: ningún enlace con slug ha salido de aquí. El día que los haya
-- repartido, un slug ya no se toca (§12).
--
-- 1. EL RECORTE SE APLICABA SIEMPRE. El `regexp_replace(..., '-[^-]*$', '')`
--    está para no partir una palabra por la mitad al cortar a 60, pero corría
--    también cuando el slug medía 25, así que se comía la última palabra de
--    todos: «El maravilloso mago de Oz» daba `el-maravilloso-mago-de` y
--    «Harry Potter y la Orden del Fénix», `harry-potter-y-la-orden-del`.
--
-- 2. LA Ñ NO SE TRADUCÍA, y no por estar fuera de la lista: hay títulos
--    guardados en forma DESCOMPUESTA (NFD), donde «ñ» son dos caracteres —una
--    «n» y una tilde suelta— y `translate` no ve ninguna «ñ» que traducir. La
--    tilde caía después en el `[^a-z0-9]`, así que «El Señor de los Anillos»
--    daba `el-sen-or-de-los-anillos`. Se arregla con `normalize(s, NFC)`, que
--    recompone el carácter antes de traducirlo.
--
-- 3. LAS BARRAS PEGADAS NO CORTABAN. El catálogo trae «Escritos sobre la
--    histeria/ Writings on Hysteria», sin espacio delante, y el separador
--    buscado era « / ». Ahora se buscan las dos formas, y lo mismo con «:».
--
-- De paso la función pasa de un regexp con alternativas a un bucle sobre la
-- lista de separadores: hace exactamente lo mismo y se puede leer.
--
-- NINGUNA POLÍTICA CAMBIA. Sigue siendo catálogo.

create or replace function private.slug_de_titulo(t text)
returns text
language plpgsql
immutable
as $$
declare
  s text := t;
  sep text;
  i int;
begin
  -- 1. corta en el primer separador de subtítulo o colección. El mínimo de 3
  -- evita destripar un título que empiece por el separador.
  foreach sep in array array[': ', ':', ' / ', '/', ' | ', '|', ' - ', ' (']
  loop
    i := position(sep in s);
    if i > 3 then
      s := left(s, i - 1);
    end if;
  end loop;

  -- 2. fuera los acentos. `normalize(..., NFC)` primero, por el punto 2 de
  -- arriba. `unaccent` sería una extensión nueva y aquí no hace falta (§2).
  s := translate(
         lower(normalize(s, NFC)),
         'áéíóúüñàèìòùâêîôûäëïöçãõ',
         'aeiouunaeiouaeiouaeiocao'
       );

  -- 3. lo que no sea letra o número pasa a ser un guion
  s := trim(both '-' from regexp_replace(s, '[^a-z0-9]+', '-', 'g'));

  -- 4. y SOLO si pasa de 60, se recorta sin partir una palabra
  if length(s) > 60 then
    s := regexp_replace(left(s, 60), '-[^-]*$', '');
  end if;

  return nullif(s, '');
end;
$$;

-- Recálculo. El trigger se apaga mientras dura, porque si no saltaría al
-- poner la columna a NULL y volvería a rellenarla viendo todavía los slugs
-- viejos de las demás.
alter table public.works disable trigger works_slug;

update public.works set slug = null;

do $$
declare
  o record;
begin
  for o in
    select id, coalesce(title_es, original_title) as t
    from public.works
    where not (data_source = 'user' and verified is not true)
    order by created_at, id
  loop
    update public.works set slug = private.slug_libre(o.t, o.id) where id = o.id;
  end loop;
end;
$$;

alter table public.works enable trigger works_slug;
