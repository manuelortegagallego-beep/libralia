-- Prueba de aceptación de los términos (20-12-2026)
--
-- Hasta hoy la app enseñaba el aviso "Al crear la cuenta aceptas..." pero no
-- guardaba rastro de nada: no se podía decir quién aceptó qué ni cuándo. En
-- una beta de 10-20 personas da igual; el día que el registro se abra, deja
-- de dar igual, y entonces el dato de las cuentas viejas ya no se puede
-- inventar hacia atrás.
--
-- NO CAMBIA NINGUNA POLÍTICA. Son dos columnas de `profiles`, que ya tiene
-- las suyas: el dueño lee y escribe su perfil, y un contacto lo lee. Que un
-- contacto pueda ver la fecha en que aceptaste los términos es inocuo —ya ve
-- tu `created_at`, que es prácticamente el mismo instante— y además RLS no
-- podría evitarlo aunque se quisiera: una política decide qué FILAS, no qué
-- COLUMNAS (el mismo motivo por el que marcar un mensaje como leído es una
-- función y no una política, §4.20).
--
-- POR QUÉ LO ESCRIBE UN TRIGGER Y NO LA APP, como en §4.5 y §4.18: hay
-- cuatro caminos de alta —email en /registro, y "Continuar con Google" desde
-- /registro, /login y la portada—, y el alta con Google ni siquiera pasa por
-- un formulario nuestro: la fila de `auth.users` la crea Supabase y el perfil
-- nace de `private.handle_new_user`. Si lo escribiera la app, el camino de
-- Google se quedaría sin sellar, que es exactamente el fallo que esto viene a
-- cerrar.

-- La versión vigente de los términos. Cambiarla exige una migración nueva, y
-- eso es lo que se quiere: deja rastro de cuándo cambió el documento.
create function private.version_terminos() returns text
language sql immutable set search_path = '' as $$
  select '2026-12-20'::text;
$$;

-- SIN DEFAULT, Y ES LO IMPORTANTE DE ESTA MIGRACIÓN. Desde PostgreSQL 11 un
-- `add column ... default` rellena también las filas que ya existían, y eso
-- aquí sería falsificar un hecho: nadie de la beta aceptó unos términos que
-- hasta hoy no existían. Se quedan en NULL, que significa "no consta
-- aceptación", y cuando haya una versión nueva se les pedirá como a todos.
alter table public.profiles
  add column terms_accepted_at timestamptz,
  add column terms_version     text;

comment on column public.profiles.terms_accepted_at is
  'Cuándo se aceptaron los términos. NULL = cuenta anterior al 20-12-2026, no consta aceptación.';
comment on column public.profiles.terms_version is
  'Qué versión se aceptó, para saber a quién hay que volver a preguntar cuando cambie.';

-- Sella el perfil al crearlo, venga del formulario o de Google.
create function private.profiles_sellar_terminos() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.terms_accepted_at := now();
  new.terms_version     := private.version_terminos();
  return new;
end $$;

create trigger profiles_sellar_terminos before insert on public.profiles
  for each row execute function private.profiles_sellar_terminos();

-- Y lo vuelve inmutable, con el patrón de `alta_redundante` (§4.18): sin
-- esto no serviría como prueba de nada, porque `profiles_update` deja al
-- dueño escribir su propio perfil y podría ponerse la fecha que quisiera.
-- No hace falta excepción para re-aceptar una versión nueva: cuando la haya,
-- se añadirá una función `security definer` que ponga la versión vigente sin
-- recibirla como parámetro, igual que `mis_bloqueados()` (§12).
create function private.profiles_terminos_inmutables() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.terms_accepted_at := old.terms_accepted_at;
  new.terms_version     := old.terms_version;
  return new;
end $$;

create trigger profiles_terminos_inmutables before update on public.profiles
  for each row execute function private.profiles_terminos_inmutables();
