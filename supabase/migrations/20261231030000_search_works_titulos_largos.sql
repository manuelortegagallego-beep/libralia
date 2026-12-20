-- Buscar por una parte del título, no solo por el título entero. 20-12-2026.
--
-- EL FALLO, visto en la beta: alguien tenía "Maldita Roma" en su biblioteca,
-- lo buscaba y NO salía; en su lugar salía "Maldito Karma", y la app le
-- ofrecía añadir un libro que ya tenía.
--
-- LA CAUSA no era el chip "En tu biblioteca" ni `obrasEnMiBiblioteca`: era que
-- `search_works` no devolvía la obra. Google guarda los títulos enteros, con
-- subtítulo y colección, así que esa obra se llama en el catálogo
--
--   "Maldita Roma (Serie Julio César 2): La conquista del poder de Julio César"
--
-- y `similarity()` normaliza por la longitud de LAS DOS cadenas, de modo que
-- comparar 12 caracteres contra 74 da poco por mucho que una contenga a la
-- otra. Medido contra producción:
--
--   similarity('Maldita Roma (Serie Julio César 2): ...', 'Maldita Roma') = 0.236
--   similarity('Maldito Karma',                           'Maldita Roma') = 0.350
--
-- El umbral es 0,3: el libro exacto se quedaba FUERA del `where` y el que no
-- tenía nada que ver entraba. No es un caso raro: de las 108 obras que había
-- en bibliotecas, 23 tienen título de más de 40 caracteres y 6 no se
-- encontraban escribiendo su parte corta — "La Historia Interminable",
-- "Roma soy yo", "Les Misérables", "Misión olvido" y "Neurociencia para
-- educadores", además de "Maldita Roma".
--
-- EL ARREGLO: añadir `strict_word_similarity` (operador `<<%`), que es
-- justamente lo contrario: mide cuánto se parece lo escrito a la MEJOR
-- porción del título, respetando límites de palabra, sin penalizar lo que
-- venga detrás. Para el caso de arriba vale 1,0.
--
-- Es ADITIVO, y eso importa: el `where` solo gana un `or`, así que nada de lo
-- que salía antes deja de salir. La tolerancia a erratas, que es lo que aporta
-- `similarity`, se conserva entera ("Maldto Karma" sigue encontrando "Maldito
-- Karma"). El `score` pasa a ser el mayor de cuatro medidas en vez de dos:
-- solo puede subir, y coloca delante la coincidencia exacta.
--
-- El mínimo de 3 caracteres es para no inundar: `<<%` con una o dos letras
-- engancharía media biblioteca. Por debajo de eso se busca como siempre.
--
-- NO TOCA LA AUTORIZACIÓN. El filtro que esconde las altas manuales sin
-- verificar (20261215000000) es un `and` aparte y sigue aplicándose a la rama
-- nueva igual que a la vieja; los casos 36, 37 y 131 lo vigilan. `works` se
-- lee con `works_select using (true)`: esto es catálogo, no datos de nadie.
--
-- El índice sirve tal cual: `works_original_title_trgm` y `works_title_es_trgm`
-- son GIN con `gin_trgm_ops`, que soporta `<<%` además de `%`.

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
      -- Nuevo: lo escrito aparece DENTRO del título.
      or (
        char_length(btrim(q)) >= 3
        and (q <<% w.original_title or q <<% coalesce(w.title_es, ''))
      )
    )
    and (
      not (w.data_source = 'user' and not w.verified)
      or w.created_by = (select auth.uid())
    )
  order by score desc
  limit least(coalesce(lim, 10), 50);
$$;

grant execute on function public.search_works(text, integer) to anon, authenticated;
