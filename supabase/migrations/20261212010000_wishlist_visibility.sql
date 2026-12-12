-- Visibilidad independiente para wishlist/pendiente (reading_status = 'to_read').
-- Hasta ahora un único campo `visibility` cubría todo el libro. A partir de
-- aquí, cuando el libro está en wishlist o pendiente se usa este campo nuevo;
-- para "leyendo"/"leído"/"abandonado" se sigue usando `visibility` (que es
-- además la que clampa las reading_sessions). Son independientes a propósito:
-- alguien puede, por ejemplo, tener su wishlist pública y sus lecturas privadas.
alter table public.user_books
  add column wishlist_visibility public.visibility_level not null default 'private';
alter table public.user_books
  alter column wishlist_visibility drop default;

create or replace function private.user_books_defaults() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_default public.visibility_level;
begin
  if new.visibility is null or new.wishlist_visibility is null then
    select default_visibility into v_default from public.profiles where id = new.user_id;
  end if;
  if new.visibility is null then
    new.visibility := v_default;
  end if;
  if new.wishlist_visibility is null then
    new.wishlist_visibility := v_default;
  end if;
  return new;
end $$;

drop policy user_books_select on public.user_books;
create policy user_books_select on public.user_books for select to anon, authenticated
  using (
    private.can_view(
      user_id,
      case when reading_status = 'to_read' then wishlist_visibility else visibility end
    )
  );
