-- external_identifiers se quedó fuera del "grant insert" de 20261212040000 por
-- descuido. Solo escribe ahí el service_role (altas desde catálogo, vía
-- cliente admin): "authenticated" no tiene política RLS de INSERT para esta
-- tabla, así que no necesita el privilegio. Sin esto, el insert fallaba en
-- silencio (el código no comprobaba el error) y los libros de catálogo se
-- guardaban sin procedencia.
grant insert on public.external_identifiers to service_role;
