-- Lista cerrada de géneros (editable). Es la lista a la que luego se normalizará con IA.
insert into public.genres (slug, name_es) values
  ('novela',              'Novela'),
  ('cuento',              'Cuento y relato'),
  ('poesia',              'Poesía'),
  ('teatro',              'Teatro'),
  ('ensayo',              'Ensayo'),
  ('biografia',           'Biografía y memorias'),
  ('historia',            'Historia'),
  ('ciencia-ficcion',     'Ciencia ficción'),
  ('fantasia',            'Fantasía'),
  ('novela-negra',        'Novela negra y policíaca'),
  ('terror',              'Terror'),
  ('romantica',           'Novela romántica'),
  ('infantil',            'Infantil'),
  ('juvenil',             'Juvenil'),
  ('comic',               'Cómic y novela gráfica'),
  ('divulgacion',         'Divulgación científica'),
  ('filosofia',           'Filosofía'),
  ('clasico',             'Clásicos')
on conflict (slug) do nothing;
