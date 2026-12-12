-- En el stack local, "authenticated" y "service_role" reciben por defecto privilegios de tabla
-- amplios (vía el bootstrap del propio proyecto Supabase). En un proyecto nuevo de Supabase Cloud
-- creado y migrado por CLI, ese bootstrap implícito no llegó a aplicarse para estas tablas, así que
-- lo dejamos explícito aquí. Esto NO cambia el modelo de privacidad: las políticas RLS ya existentes
-- siguen siendo la única puerta real; esto solo asegura que el chequeo de privilegio de tabla (previo
-- a RLS) no bloquee lo que esas políticas ya permiten.

grant select on public.profiles, public.user_books, public.reading_sessions,
                public.persons, public.works, public.work_contributors, public.genres,
                public.work_genres, public.editions, public.external_identifiers,
                public.blocks, public.contacts
  to authenticated, service_role;

grant insert on public.persons, public.works, public.editions, public.work_contributors,
                public.work_genres, public.user_books, public.reading_sessions,
                public.blocks, public.contacts
  to authenticated, service_role;

grant update on public.profiles, public.user_books, public.reading_sessions, public.contacts
  to authenticated, service_role;

grant delete on public.user_books, public.reading_sessions, public.blocks, public.contacts
  to authenticated, service_role;
