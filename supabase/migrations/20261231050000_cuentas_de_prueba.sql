-- Marcar en la base las cuentas que crean las pruebas. 20-12-2026.
--
-- EL PROBLEMA. La batería de Playwright corre contra Supabase Cloud, no
-- contra una base local (no hay Docker), así que cada ejecución deja unos
-- cientos de cuentas de prueba en producción. Hasta hoy la limpieza las
-- distinguía **por la forma del nombre** (`prefijo_5-6caracteres`). El
-- 20-12-2026 eso funcionó —de hecho protegió solo a cinco personas que se
-- registraron mientras corría el borrado— pero es frágil por los dos lados:
--
--   * basta que un script nuevo nombre a sus cuentas de otra manera para que
--     una cuenta de prueba sobreviva a la limpieza;
--   * y basta que una persona real elija un nombre con esa forma para que se
--     la lleve por delante.
--
-- No es un criterio del que se pueda uno fiar para una operación
-- irreversible, así que la cuenta pasa a llevar la marca encima.
--
-- `default false` ES CORRECTO AQUÍ, y conviene decir por qué, porque el
-- 20-12-2026 se razonó justo al revés con `profiles.terms_accepted_at`
-- (CLAUDE.md §9): allí un default habría inventado un hecho —nadie había
-- aceptado unos términos que no existían—, mientras que aquí, tras la
-- limpieza, las 14 filas que quedan son personas y `false` es la verdad
-- sobre todas ellas.
--
-- QUIÉN LA ESCRIBE: el servidor, nunca el usuario. `profiles_update` deja al
-- dueño escribir su perfil, y una política decide qué FILAS, no qué COLUMNAS
-- (§4.20), así que sin un trigger cualquiera podría quitarse la marca —o
-- ponérsela y provocar que le borremos la cuenta— y el criterio no probaría
-- nada. Mismo patrón que `profiles_terminos_inmutables` (§9) y que
-- `alta_redundante` (§4.18).
--
-- EL CÓDIGO DE LA APLICACIÓN NO SE TOCA, y es deliberado: la marca es una
-- necesidad de las pruebas, no del producto, así que meterla en el camino de
-- registro sería añadir una rama en el punto más frágil del embudo para
-- resolver un problema que no es suyo. La escribe la propia batería con la
-- clave de servicio, que es quien crea esas cuentas y quien sabe que lo son.
--
-- ESTO NO ES AUTORIZACIÓN (§4.1). `is_test` no decide quién ve qué: decide
-- qué se borra en una limpieza manual. NINGUNA POLÍTICA CAMBIA. Que un
-- contacto pueda leer la columna es inocuo, igual que puede leer
-- `terms_accepted_at` o `created_at`.

alter table public.profiles
  add column is_test boolean not null default false;

comment on column public.profiles.is_test is
  'Cuenta creada por las pruebas automáticas. La marca la propia bateria con '
  'la clave de servicio, justo despues de crearla; el codigo de la aplicacion '
  'no la escribe nunca. scripts/limpiar-datos-de-prueba.sql borra por aqui.';

create function private.profiles_is_test_inmutable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Si hay un usuario autenticado detrás de la escritura, se repone el valor:
  -- nadie se marca ni se desmarca desde la aplicación.
  --
  -- Con auth.uid() nulo se deja pasar, y eso es a propósito: así escriben el
  -- cliente de servicio (que es quien marca la cuenta al crearla) y las
  -- consultas administrativas. No es un agujero, porque la clave de servicio
  -- jamás llega al navegador (§4.11) y quien la tenga puede hacer cualquier
  -- cosa de todos modos.
  if (select auth.uid()) is not null and new.is_test is distinct from old.is_test then
    new.is_test := old.is_test;
  end if;
  return new;
end $$;

create trigger profiles_is_test_inmutable
  before update on public.profiles
  for each row execute function private.profiles_is_test_inmutable();
