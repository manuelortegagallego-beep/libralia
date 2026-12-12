-- Las altas manuales (data_source = 'user') nacen sin verificar (verified =
-- false por defecto) y hasta ahora salían igual que cualquier otra en el
-- buscador compartido. A partir de ahora quedan ocultas en search_works
-- para todo el mundo salvo para quien las creó, mientras no se verifiquen
-- a mano (de momento en Supabase Studio, igual que los reports).
--
-- Las altas por catálogo (ISBN) también nacen con verified = false, pero no
-- se ocultan: su data_source sigue siendo 'catalog', así que no entran en
-- esta condición y el flujo ya probado de altas por ISBN no cambia.
create or replace function public.search_works(q text, lim integer default 10)
returns table (id uuid, original_title text, title_es text, first_year smallint, score real)
language sql stable set search_path = public, extensions as $$
  select w.id, w.original_title, w.title_es, w.first_year,
         greatest(similarity(w.original_title, q), similarity(coalesce(w.title_es, ''), q)) as score
  from public.works w
  where w.merged_into is null
    and (w.original_title % q or w.title_es % q)
    and (
      not (w.data_source = 'user' and not w.verified)
      or w.created_by = (select auth.uid())
    )
  order by score desc
  limit least(coalesce(lim, 10), 50);
$$;
