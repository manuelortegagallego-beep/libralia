-- Desempate del buscador: entre dos títulos que puntúan igual, primero el más
-- corto. 20-12-2026, el mismo día y corrigiendo a 20261231030000.
--
-- EL FALLO QUE INTRODUJO LA MIGRACIÓN ANTERIOR. Al sumar
-- `strict_word_similarity`, buscar "Patria" pasó a dar **tres resultados
-- empatados a 1,0**:
--
--   "Patria"                                                      -> 1,0
--   "Patria: (basado en la novela homónima de Fernando Aramburu)" -> 1,0
--   "For la Patria: Politics and the Armed Forces"                -> 1,0
--
-- Antes no empataban, porque `similarity` penaliza el título largo y los dos
-- últimos puntuaban bajo. Con `order by score desc` y empate, el orden que
-- devuelve PostgreSQL es **indeterminado**: no está mal, pero es arbitrario, y
-- buscando "Patria" lo que tiene que salir primero es el libro que se llama
-- "Patria".
--
-- Lo cazó la batería, no el repaso a mano: `smoke33`, `smoke34` y `smoke39`
-- eligen el primer resultado de buscar "Patria" y a partir de ahí comprueban
-- avisos y reacciones, así que empezaron a hablar del libro equivocado. Tres
-- pruebas de notificaciones fallando por un `order by`.
--
-- EL ARREGLO: desempatar por longitud del título, el más corto delante. Entre
-- dos coincidencias igual de buenas, la más ajustada es la que no arrastra
-- subtítulo ni colección. De paso el orden pasa a ser **determinista**, que es
-- lo que una prueba necesita para poder afirmar algo.
--
-- No cambia qué se devuelve, solo en qué orden. La función sigue siendo la de
-- 20261231030000 en todo lo demás, incluido el filtro de las altas manuales
-- sin verificar; **ninguna política cambia**.

create or replace function public.search_works(q text, lim integer default 10)
returns table (id uuid, original_title text, title_es text, first_year smallint, score real)
language sql stable set search_path = public, extensions as $$
  select w.id, w.original_title, w.title_es, w.first_year,
         greatest(
           similarity(w.original_title, q),
           similarity(coalesce(w.title_es, ''), q),
           strict_word_similarity(q, w.original_title),
           strict_word_similarity(q, coalesce(w.title_es, ''))
         ) as score
  from public.works w
  where w.merged_into is null
    and (
      -- Como siempre: parecido global, que es lo que tolera las erratas.
      w.original_title % q
      or w.title_es % q
      -- Lo escrito aparece DENTRO del título (20261231030000).
      or (
        char_length(btrim(q)) >= 3
        and (q <<% w.original_title or q <<% coalesce(w.title_es, ''))
      )
    )
    and (
      not (w.data_source = 'user' and not w.verified)
      or w.created_by = (select auth.uid())
    )
  order by score desc,
           char_length(coalesce(w.title_es, w.original_title)) asc,
           w.id
  limit least(coalesce(lim, 10), 50);
$$;

grant execute on function public.search_works(text, integer) to anon, authenticated;
