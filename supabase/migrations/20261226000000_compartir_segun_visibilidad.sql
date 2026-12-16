-- Lo que es para contactos se comparte; lo privado no (16-12-2026).
--
-- Hasta hoy `shared_to_feed` era una decisión aparte de la visibilidad: cada
-- alta y cada lectura pasaba por una pantalla de confirmación ("¿quieres
-- compartirlo con tus contactos?") y solo entraba en el feed con un sí
-- explícito (CLAUDE.md §4.5). Decisión expresa del 16-12-2026: se funden. El
-- toggle Privado / Contactos decide las dos cosas y esa pantalla desaparece.
--
-- Se hace con un trigger y no en la app porque hay muchos caminos de
-- escritura (alta manual, por ISBN, por catálogo, "Me lo apunto", "También lo
-- leí", el toggle de la ficha, y el recorte en cascada cuando el libro se
-- vuelve menos público). Olvidar uno daría un comportamiento incoherente que
-- el usuario no podría explicarse, y aquí lo que está en juego es qué ve la
-- gente.
--
-- LO QUE NO SE TOCA:
--   * Las filas que ya existen. Quien dijo "No, gracias" durante la beta
--     sigue sin aparecer en ningún feed: fue una decisión suya y no se revoca
--     a su espalda. Solo cambia lo que se escriba de ahora en adelante (y lo
--     viejo, en cuanto su dueño vuelva a tocarle la visibilidad).
--   * Las vistas `feed_altas` / `feed_lecturas`. Siguen exigiendo
--     `shared_to_feed`, siguen siendo `security_invoker` y siguen apoyadas en
--     `can_view`. Por eso esta migración no cambia ninguna política y la
--     matriz de permisos de la suite pgTAP no se mueve: esto decide
--     DIFUSIÓN, nunca permiso.
--   * `profiles.share_activity`, que sigue mandando por encima de todo: si
--     está apagado, las vistas no devuelven nada aunque `shared_to_feed` sea
--     true, así que no hace falta mirarlo aquí.

create function private.compartir_segun_visibilidad() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Privado no se comparte; cualquier otro nivel, sí. `visibility` es not
  -- null al llegar aquí porque los triggers que la rellenan corren antes
  -- (ver el porqué de los nombres, más abajo).
  new.shared_to_feed := (new.visibility <> 'private');
  return new;
end;
$$;

-- El sufijo `zz_` no es decorativo: PostgreSQL dispara los triggers BEFORE
-- del mismo evento en orden alfabético por nombre, y estos dos tienen que
-- correr DESPUÉS de los que rellenan `visibility` cuando llega nula
-- (`user_books_before_insert`, que toma profiles.default_visibility, y
-- `reading_sessions_visibility`, que hereda la del libro y la recorta). Si
-- corrieran antes verían NULL, y `NULL <> 'private'` es NULL, así que
-- `shared_to_feed` se quedaría nulo y la fila violaría su propio not null.
create trigger user_books_zz_compartir
  before insert or update of visibility on public.user_books
  for each row execute function private.compartir_segun_visibilidad();

create trigger reading_sessions_zz_compartir
  before insert or update of visibility on public.reading_sessions
  for each row execute function private.compartir_segun_visibilidad();
