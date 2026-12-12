-- Listas personalizadas de libros (Fase 4). Un libro puede estar en varias
-- listas, esté o no en la biblioteca del usuario. La visibilidad vive solo en
-- la lista (no hay visibilidad por libro dentro de ella): un extraño que no
-- cumpla private.can_view ni siquiera sabe que la lista existe.

create table public.lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 100),
  description text check (char_length(description) <= 500),
  visibility  public.visibility_level not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index lists_user_idx on public.lists (user_id);
create trigger lists_updated_at before update on public.lists
  for each row execute function private.set_updated_at();

create function private.lists_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.visibility is null then
    select default_visibility into new.visibility from public.profiles where id = new.user_id;
  end if;
  return new;
end $$;
create trigger lists_before_insert before insert on public.lists
  for each row execute function private.lists_defaults();

create table public.list_items (
  list_id  uuid not null references public.lists (id) on delete cascade,
  work_id  uuid not null references public.works (id),
  added_at timestamptz not null default now(),
  primary key (list_id, work_id)
);
create index list_items_work_idx on public.list_items (work_id);

alter table public.lists      enable row level security;
alter table public.list_items enable row level security;

create policy lists_select on public.lists for select to anon, authenticated
  using (private.can_view(user_id, visibility));
create policy lists_insert on public.lists for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy lists_update on public.lists for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy lists_delete on public.lists for delete to authenticated
  using (user_id = (select auth.uid()));

-- list_items no tiene visibilidad propia: se ve/edita según la lista a la que pertenece.
create policy list_items_select on public.list_items for select to anon, authenticated
  using (
    exists (
      select 1 from public.lists l
      where l.id = list_items.list_id and private.can_view(l.user_id, l.visibility)
    )
  );
create policy list_items_insert on public.list_items for insert to authenticated
  with check (
    exists (
      select 1 from public.lists l
      where l.id = list_items.list_id and l.user_id = (select auth.uid())
    )
  );
create policy list_items_delete on public.list_items for delete to authenticated
  using (
    exists (
      select 1 from public.lists l
      where l.id = list_items.list_id and l.user_id = (select auth.uid())
    )
  );

-- Permisos de tabla explícitos: en Supabase Cloud "authenticated"/"service_role"
-- no los reciben por defecto como sí pasaba en el stack local (ver migración
-- 20261212040000). anon solo necesita SELECT (igual que el resto del catálogo).
revoke all on public.lists, public.list_items from anon;
grant select on public.lists, public.list_items to anon, authenticated, service_role;
grant insert, update, delete on public.lists to authenticated, service_role;
grant insert, delete on public.list_items to authenticated, service_role;
