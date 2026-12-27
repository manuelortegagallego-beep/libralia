-- Categorías: lista larga, orden dentro de la obra, y una marca de revisado.
-- 27-12-2026.
--
-- EL PROBLEMA, MEDIDO ANTES DE TOCAR NADA. De las 397 filas de
-- `work_genres` que había en producción, **215 eran «Novela»** (54 %) y
-- **75 «Infantil»** (19 %), mientras que «Ciencia ficción», «Terror»,
-- «Filosofía» y «Cuento y relato» estaban **a cero**, lo cual es imposible
-- en una base con 619 obras.
--
-- Y la etiqueta «Infantil» no es que estuviera sesgada: es que mentía. De
-- los 7 libros marcados así que alguien tenía en su biblioteca, **6 estaban
-- mal**: «Patria», «Cometas en el cielo», «Un mundo sin fin», «Novela de
-- ajedrez», «El prisionero del cielo» y «Los asquerosos». El único acertado
-- lo decía en el propio título.
--
-- Las dos causas son distintas y hacen falta las dos:
--
--   1. `'juvenile fiction': 'infantil'` en `src/lib/catalogo/categorias.ts`.
--      Google usa `Juvenile Fiction` como cajón BISAC para casi todo lo que
--      no etiqueta como adulto. Esa línea sola explica el 86 % de error, y
--      seguía produciéndolo en cada alta nueva. Se quita en el código, no
--      aquí.
--   2. **No había dónde meter la novela histórica**, que es media
--      biblioteca de los usuarios (Falcones, Posteguillo, Asensi, Follett,
--      Maeso de la Torre, Eslava Galán). Por eso «Novela» era el cajón de
--      sastre. Eso se arregla abajo.
--
-- ESTO NO ES AUTORIZACIÓN (CLAUDE.md §4.1). `genres` y `work_genres` ya se
-- leen con `using (true)`: son catálogo, no datos de nadie. **Ninguna
-- política cambia** y la matriz de permisos no se mueve.

-- ---------------------------------------------------------------------------
-- 1. Dieciocho categorías nuevas: de 18 a 36
-- ---------------------------------------------------------------------------
--
-- No se renombra ni se borra ninguna de las 18 que ya había. Importa, y no
-- es cosmético: el filtro de Biblioteca compara por `name_es`, no por slug
-- (`/biblioteca?categoria=Novela`), así que renombrar una rompería los
-- enlaces ya repartidos.
--
-- «Clásicos» se queda y **convive** con el género real: no es un género,
-- es una etiqueta transversal. «El perro de los Baskerville» es a la vez
-- policíaca y clásico, y hasta hoy tenía que elegir. Decisión expresa del
-- 27-12-2026: nunca será la única categoría de un libro.

insert into public.genres (slug, name_es) values
  -- Ficción
  ('novela-historica',    'Novela histórica'),
  ('thriller',            'Thriller y suspense'),
  ('aventuras',           'Aventuras'),
  ('humor',               'Humor'),
  ('erotica',             'Erótica'),
  -- No ficción
  ('psicologia',          'Psicología'),
  ('autoayuda',           'Autoayuda y desarrollo personal'),
  ('salud',               'Salud y bienestar'),
  ('religion',            'Religión y espiritualidad'),
  ('politica',            'Política y actualidad'),
  ('empresa',             'Empresa y economía'),
  ('viajes',              'Viajes'),
  ('cocina',              'Cocina'),
  ('arte',                'Arte y fotografía'),
  ('deporte',             'Deporte'),
  ('educacion',           'Educación y pedagogía'),
  ('naturaleza',          'Naturaleza y medio ambiente'),
  ('tecnologia',          'Tecnología e informática')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Orden de las categorías dentro de una obra
-- ---------------------------------------------------------------------------
--
-- Hasta hoy la PK de `work_genres` era `(work_id, genre_id)` y nada más, o
-- sea que **no había orden**. La fila de Biblioteca coge una con `.find()`,
-- que devuelve la primera que llegue: arbitraria. Así que «la categoría
-- principal» no se podía ni expresar, y un libro podía verse etiquetado por
-- su categoría menos representativa.
--
-- Mismo patrón que `work_contributors.position`, que ya estaba en el
-- esquema inicial por este mismo motivo (el primer autor es el autor).
--
-- Las filas que ya existen nacen todas a 0, o sea empatadas, que es
-- exactamente lo que pasaba antes: esto no cambia nada hacia atrás. El
-- orden de verdad lo escribe la revisión (`scripts/aplicar-categorias.mjs`),
-- que reemplaza las filas de cada obra con 0, 1 y 2.

alter table public.work_genres
  add column if not exists position smallint not null default 0;

-- ---------------------------------------------------------------------------
-- 3. La marca de revisado
-- ---------------------------------------------------------------------------
--
-- `NULL` = no consta revisión. Cuándo se revisó, no solo si.
--
-- SIN `default`, A PROPÓSITO, y es lo importante de esta parte. Desde
-- PostgreSQL 11 un `add column ... default` rellena también las filas
-- existentes, y eso afirmaría un hecho falso: que las 619 obras ya se
-- revisaron una por una. Es el mismo razonamiento que `terms_accepted_at`
-- (CLAUDE.md §9) y el contrario que `profiles.is_test`, donde `false` sí
-- era la verdad sobre todas las filas.
--
-- NO HACE FALTA TRIGGER DE INMUTABILIDAD, al revés que `alta_redundante`
-- (§4.18), `terms_accepted_at` y `is_test` (§9). Aquellas tres cuelgan de
-- `profiles` y `user_books`, que **sí** tienen política de update, así que
-- sin trigger cualquiera podría escribirse el valor que quisiera. Aquí hay
-- doble candado por construcción: `works` **no tiene ninguna política de
-- UPDATE**, y además `authenticated` no recibe `grant update` sobre ella
-- (ver el punto 4). Las dos puertas están cerradas antes de llegar.

alter table public.works
  add column if not exists categories_reviewed_at timestamptz;

comment on column public.works.categories_reviewed_at is
  'Cuándo se revisaron a mano las categorías de esta obra. NULL = sin revisar. No se escribe desde la aplicación.';

-- ---------------------------------------------------------------------------
-- 4. Dos grants que faltaban, solo para service_role
-- ---------------------------------------------------------------------------
--
-- En este proyecto los privilegios de tabla son explícitos uno a uno y no se
-- heredan (ver `20261212040000_grants_authenticated.sql`). A `work_genres`
-- le faltaba el `delete` y a `works` el `update`, así que el script de
-- revisión no podría **sustituir** una categoría mala: borrar la fila vieja
-- daría `permission denied`. Es el mismo muro con el que se topó el borrado
-- del duplicado «Jasón» el 26-12-2026 en `external_identifiers`.
--
-- `authenticated` QUEDA FUERA A PROPÓSITO: es lo que mantiene las
-- categorías revisadas y la marca inescribibles desde la aplicación sin
-- necesidad de trigger. Son privilegios de tabla, no autorización de filas:
-- **ninguna política cambia**.

grant delete on public.work_genres to service_role;
grant update on public.works       to service_role;
