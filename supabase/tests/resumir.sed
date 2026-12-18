# Para poder leer de verdad el resultado de la suite pgTAP.
#
# `supabase db query --remote` devuelve SOLO la última fila de la última
# sentencia, así que una suite con rojos en medio se ve exactamente igual que
# una entera en verde: la última línea dice "ok 78" y los 20 fallos anteriores
# no se enseñan. Esto pasa cada aserción por una tabla temporal y termina con
# un único select de lo que NO empieza por "ok".
#
#   sed -f supabase/tests/resumir.sed supabase/tests/privacy.test.sql > /tmp/suite.sql
#   npx supabase db query --remote --yes -f /tmp/suite.sql
#
# Devuelve "N casos, TODOS EN VERDE" o la lista de los que fallan.
#
# El número del plan va escrito abajo: si cambia, hay que cambiarlo aquí.

s/^select is(/insert into _res select is(/
s/^select isnt(/insert into _res select isnt(/
s/^select plan(102);/select plan(102);\ncreate temp table _res(l text);/
s|^select \* from finish();|select coalesce(string_agg(l, chr(10)), (select count(*)::text from _res) \|\| ' casos, TODOS EN VERDE') as resultado from _res where l not like 'ok %';|
