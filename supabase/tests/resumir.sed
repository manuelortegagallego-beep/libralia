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
# El numero del plan va escrito abajo: si cambia, hay que cambiarlo aquí.
#
# Y OJO: aquí hay una línea por CADA forma de aserción que use la suite. Una
# que no esté listada no entra en la tabla temporal, así que no se cuenta y,
# sobre todo, un fallo suyo no se enseña. Pasó con `is_empty` el 21-12-2026:
# el resumen decía "141 casos" habiendo 142 en el plan, y ese uno iba a
# ciegas. Si el descuadre vuelve a aparecer, el que falta es de una forma
# nueva.

s/^select is(/insert into _res select is(/
s/^select isnt(/insert into _res select isnt(/
s/^select is_empty(/insert into _res select is_empty(/
s/^select plan(142);/select plan(142);\ncreate temp table _res(l text);/
s|^select \* from finish();|select coalesce(string_agg(l, chr(10)), (select count(*)::text from _res) \|\| ' casos, TODOS EN VERDE') as resultado from _res where l not like 'ok %';|
