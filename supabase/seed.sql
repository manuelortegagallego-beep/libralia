-- Lista cerrada de categorías. La interfaz las llama «categorías» aunque la
-- tabla se llame `genres` (CLAUDE.md §12).
--
-- Pasó de 18 a 36 el 27-12-2026: con 18 no había dónde meter la novela
-- histórica, que es media biblioteca de los usuarios, y por eso «Novela» se
-- había convertido en el 54 % de las filas. La migración
-- `20270101000000_categorias_revisadas.sql` añade las mismas 18 a la base
-- que ya existe; aquí están para que una base nueva nazca igual.
--
-- No se renombra ninguna: el filtro de Biblioteca compara por `name_es`
-- (`/biblioteca?categoria=Novela`), así que un renombrado rompería los
-- enlaces ya repartidos.

insert into public.genres (slug, name_es) values
  -- Ficción, por forma
  ('novela',              'Novela'),
  ('novela-historica',    'Novela histórica'),
  ('novela-negra',        'Novela negra y policíaca'),
  ('thriller',            'Thriller y suspense'),
  ('ciencia-ficcion',     'Ciencia ficción'),
  ('fantasia',            'Fantasía'),
  ('terror',              'Terror'),
  ('romantica',           'Novela romántica'),
  ('aventuras',           'Aventuras'),
  ('humor',               'Humor'),
  ('erotica',             'Erótica'),
  ('cuento',              'Cuento y relato'),
  ('poesia',              'Poesía'),
  ('teatro',              'Teatro'),
  ('comic',               'Cómic y novela gráfica'),
  -- Transversal: convive con el género real, nunca es la única (§12)
  ('clasico',             'Clásicos'),
  -- Por edad
  ('infantil',            'Infantil'),
  ('juvenil',             'Juvenil'),
  -- No ficción
  ('ensayo',              'Ensayo'),
  ('biografia',           'Biografía y memorias'),
  ('historia',            'Historia'),
  ('filosofia',           'Filosofía'),
  ('divulgacion',         'Divulgación científica'),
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
