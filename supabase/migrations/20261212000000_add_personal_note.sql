-- Nota personal de una lectura: texto libre, solo para quien la escribe.
-- No está sujeta al campo `visibility` de la lectura (a diferencia de
-- `rating`/`review`): aunque la lectura sea pública o visible para
-- contactos, esta nota nunca debe aparecer en ninguna vista, función o
-- consulta que sirva datos de OTRO usuario. Hoy (Fase 1-2) eso ya se
-- cumple porque ninguna pantalla lee reading_sessions de otra persona;
-- cuando se construya Fase 3 (ver bibliotecas de contactos, feed), hay
-- que excluir explícitamente esta columna de esas consultas.
alter table public.reading_sessions
  add column personal_note text check (char_length(personal_note) <= 2000);

-- Igual que rating/review, solo tiene sentido en una lectura terminada.
alter table public.reading_sessions
  drop constraint reading_sessions_check1;
alter table public.reading_sessions
  add constraint reading_sessions_check1
    check (
      (rating is null and review is null and personal_note is null)
      or outcome = 'finished'
    );
