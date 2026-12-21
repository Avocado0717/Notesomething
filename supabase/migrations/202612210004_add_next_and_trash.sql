begin;

alter table public.ideas
  add column next_at timestamptz,
  add column deleted_at timestamptz;

grant insert (next_at) on public.ideas to authenticated;
grant update (next_at) on public.ideas to authenticated;

create function public.clear_completed_idea_next_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.next_at := null;
  return new;
end;
$$;

create trigger clear_completed_idea_next_at
  before insert or update of done, next_at on public.ideas
  for each row when (new.done and new.next_at is not null)
  execute function public.clear_completed_idea_next_at();

create index ideas_deleted_idx on public.ideas (user_id, id) where deleted_at is not null;

create function public.has_trashed_ancestor(owner uuid, parent uuid)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  with recursive ancestors(id, parent_id, deleted_at) as (
    select id, parent_id, deleted_at from public.ideas where user_id = owner and id = parent
    union
    select idea.id, idea.parent_id, idea.deleted_at from public.ideas as idea
      join ancestors on idea.id = ancestors.parent_id
      where idea.user_id = owner
  )
  select exists (select 1 from ancestors where deleted_at is not null);
$$;

create function public.check_idea_parent()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.parent_id is not distinct from new.parent_id then
      return null;
    end if;
    if old.deleted_at is not null or public.has_trashed_ancestor(old.user_id, old.parent_id) then
      raise exception 'Restore the task before moving it' using errcode = '22023';
    end if;
  end if;
  if public.has_trashed_ancestor(new.user_id, new.parent_id) then
    raise exception 'Restore the parent task first' using errcode = '22023';
  end if;
  return null;
end;
$$;

create trigger check_idea_parent
  after insert or update of parent_id on public.ideas
  for each row execute function public.check_idea_parent();

create function public.read_idea_rows(owner uuid, include_deleted boolean)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with recursive hidden(id) as (
    select id from public.ideas
      where not include_deleted and user_id = owner and deleted_at is not null
    union
    select idea.id from public.ideas as idea
      join hidden on idea.parent_id = hidden.id where idea.user_id = owner
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'parent_id', parent_id, 'title', title, 'content', content, 'done', done,
    'created_at', created_at, 'updated_at', updated_at, 'completed_at', completed_at,
    'next_at', next_at, 'deleted_at', deleted_at
  ) order by position, id), '[]'::jsonb)
  from public.ideas as idea
  where user_id = owner and user_id = (select auth.uid())
    and not exists (select 1 from hidden where hidden.id = idea.id);
$$;

create or replace function public.read_ideas(owner uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select public.read_idea_rows(owner, false);
$$;

create function public.set_idea_deleted(owner uuid, item_id uuid, deleted boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  parent uuid;
begin
  if owner is null or owner is distinct from auth.uid() then
    raise insufficient_privilege;
  end if;
  if deleted is null then
    raise exception 'Missing deletion state' using errcode = '22023';
  end if;
  -- Match the lock used by create_ideas and move_idea.
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 43701));
  select parent_id into strict parent from public.ideas
    where user_id = owner and id = item_id for update;
  if public.has_trashed_ancestor(owner, parent) then
    raise exception 'Restore the parent task first' using errcode = '22023';
  end if;

  update public.ideas
  set deleted_at = case when deleted then clock_timestamp() end
  where user_id = owner and id = item_id and (deleted_at is not null) is distinct from deleted;

  return public.read_idea_rows(owner, true);
end;
$$;

create or replace function public.import_ideas(owner uuid, import_id uuid, items jsonb)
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

  insert into public.ideas (id, parent_id, title, content, done, next_at)
  select (item->>'id')::uuid, (item->>'parent_id')::uuid, item->>'title',
    coalesce(item->>'content', ''), coalesce((item->>'done')::boolean, false), (item->>'next_at')::timestamptz
  from jsonb_array_elements(items) with ordinality as source(item, ord)
  order by ord;
end;
$$;

revoke execute on function public.clear_completed_idea_next_at() from public, anon, authenticated;
revoke execute on function public.has_trashed_ancestor(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.check_idea_parent() from public, anon, authenticated;
revoke execute on function public.read_idea_rows(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.set_idea_deleted(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.has_trashed_ancestor(uuid, uuid) to authenticated;
grant execute on function public.read_idea_rows(uuid, boolean) to authenticated;
grant execute on function public.set_idea_deleted(uuid, uuid, boolean) to authenticated;

commit;
