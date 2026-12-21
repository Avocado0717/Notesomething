begin;

create table public.ideas (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  parent_id uuid,
  position bigint generated always as identity,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  content text not null default '',
  done boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, parent_id) references public.ideas (user_id, id) on delete cascade,
  check (parent_id is distinct from id)
);

create index ideas_parent_idx on public.ideas (user_id, parent_id);
create index ideas_position_idx on public.ideas (user_id, position);

alter table public.ideas enable row level security;
revoke all on public.ideas from public, anon, authenticated;
grant select, delete on public.ideas to authenticated;
grant insert (user_id, id, parent_id, title, content, done) on public.ideas to authenticated;
grant update (title, content, done) on public.ideas to authenticated;

create policy "Owners can read their ideas" on public.ideas
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Owners can create their ideas" on public.ideas
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Owners can update their ideas" on public.ideas
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owners can delete their ideas" on public.ideas
  for delete to authenticated using (user_id = (select auth.uid()));

create table public.idea_imports (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  primary key (user_id, id)
);

alter table public.idea_imports enable row level security;
revoke all on public.idea_imports from public, anon, authenticated;
grant select on public.idea_imports to authenticated;
grant insert (id) on public.idea_imports to authenticated;

create policy "Owners can read their imports" on public.idea_imports
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Owners can record their imports" on public.idea_imports
  for insert to authenticated with check (user_id = (select auth.uid()));

create function public.read_ideas(owner uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'parent_id', parent_id, 'title', title, 'content', content, 'done', done
  ) order by position), '[]'::jsonb)
  from public.ideas
  where user_id = owner and user_id = (select auth.uid());
$$;

create function public.import_ideas(owner uuid, import_id uuid, items jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if owner is null or owner is distinct from auth.uid() then
    raise insufficient_privilege;
  end if;
  insert into public.idea_imports (id) values (import_id) on conflict do nothing;
  if not found then
    return;
  end if;

  insert into public.ideas (id, parent_id, title, content, done)
  select (item->>'id')::uuid, (item->>'parent_id')::uuid, item->>'title',
    coalesce(item->>'content', ''), coalesce((item->>'done')::boolean, false)
  from jsonb_array_elements(items) with ordinality as source(item, ord)
  order by ord;
end;
$$;

revoke execute on function public.read_ideas(uuid) from public, anon, authenticated;
revoke execute on function public.import_ideas(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.read_ideas(uuid) to authenticated;
grant execute on function public.import_ideas(uuid, uuid, jsonb) to authenticated;

commit;
