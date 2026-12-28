-- La sinopsis de una obra (28-12-2026).
--
-- POR QUÉ. Hasta hoy no se guardaba ninguna: `works` y `editions` no tenían
-- columna, y la única descripción que la app enseñaba era la de
-- /catalogo/google/[id], pedida al vuelo a Google y perdida en cuanto el
-- libro entraba en el catálogo. Al abrir un libro desde una lista ahora se
-- ve un modal con portada, autor, año y acciones, y ahí la sinopsis es lo
-- que de verdad ayuda a decidir.
--
-- VA EN `works` Y NO EN `editions`, aunque Google la dé por volumen (o sea,
-- por edición): la app agrupa por obra en todas partes (§5.4) y el modal
-- habla de la obra. Guardarla por edición obligaría a elegir cuál enseñar,
-- que es la misma pregunta con más pasos.
--
-- SE GUARDA, no solo se cachea, y esa fue la decisión del 28-12-2026 sobre
-- la alternativa de pedirla siempre al vuelo: así la segunda visita a un
-- libro no gasta cuota de Google ni espera a nadie. La caché de `fetch` de
-- Next dura 24 h y es por servidor; esto dura para siempre y es de todos.
--
-- PROCEDENCIA, como manda §6 para todo lo que venga de fuera: de qué
-- proveedor salió y cuándo se pidió. `description_fetched_at` es además lo
-- que permite no volver a preguntar por una obra de la que Google no tiene
-- nada: con la fecha puesta y el texto a NULL, ya se preguntó.
--
-- NO TOCA LA AUTORIZACIÓN. `works` es catálogo y se lee con
-- `works_select using (true)`: esto es una columna más de lo mismo. No hay
-- política nueva, y las dos puertas de escritura siguen cerradas para la
-- aplicación —`works` no tiene ninguna política de UPDATE y `authenticated`
-- no tiene el grant—, que es lo mismo que hace innecesario un trigger de
-- inmutabilidad en `categories_reviewed_at` (§9). Lo escribe el servidor con
-- la clave de servicio, que ya tiene `grant update on public.works` desde el
-- 27-12-2026 (20270101000000_categorias_revisadas.sql).

alter table public.works
  add column description            text check (char_length(description) <= 5000),
  -- 'google' hoy. Open Library también da descripción y no se usa (§6).
  add column description_source     text,
  -- Cuándo se preguntó, exista o no respuesta. Sin esto, una obra de la que
  -- el proveedor no sabe nada se volvería a pedir en cada visita.
  add column description_fetched_at timestamptz;

comment on column public.works.description is
  'Sinopsis de la obra, tal como la devolvió el proveedor, sin HTML. Se pide una vez y se guarda; nunca la escribe la aplicación.';
comment on column public.works.description_fetched_at is
  'Cuándo se preguntó por la sinopsis, haya texto o no: con fecha y description a NULL, el proveedor no tenía ninguna.';
