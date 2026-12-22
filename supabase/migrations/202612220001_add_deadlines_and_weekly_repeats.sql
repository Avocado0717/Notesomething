begin;

alter table public.ideas
  add column deadline date,
  add column repeat_days smallint[] not null default '{}',
  add column repeat_last_on date,
  add constraint ideas_repeat_days_valid check (
    repeat_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  );

grant insert (deadline, repeat_days, repeat_last_on) on public.ideas to authenticated;
grant update (deadline, repeat_days, repeat_last_on) on public.ideas to authenticated;

drop trigger set_idea_timestamps on public.ideas;
create trigger set_idea_timestamps
  before update of title, content, done, deadline, repeat_days, repeat_last_on on public.ideas
  for each row
  when ((old.title, old.content, old.done, old.deadline, old.repeat_days, old.repeat_last_on)
    is distinct from (new.title, new.content, new.done, new.deadline, new.repeat_days, new.repeat_last_on))
  execute function public.set_idea_timestamps();

create or replace function public.read_idea_rows(owner uuid, include_deleted boolean)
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
    'next_at', next_at, 'deleted_at', deleted_at, 'deadline', deadline,
    'repeat_days', repeat_days, 'repeat_last_on', repeat_last_on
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

create or replace function public.create_ideas(owner uuid, items jsonb)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
begin
  if owner is null or owner is distinct from auth.uid() then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 43701));

  insert into public.ideas (id, parent_id, title, content, deadline, repeat_days, repeat_last_on)
  select (item->>'id')::uuid, (item->>'parent_id')::uuid, item->>'title',
    coalesce(item->>'content', ''), (item->>'deadline')::date,
    coalesce(array(select jsonb_array_elements_text(item->'repeat_days')::smallint), '{}'),
    (item->>'repeat_last_on')::date
  from jsonb_array_elements(items) with ordinality as source(item, ord)
  order by ord
  on conflict (user_id, id) do nothing;

  with requested as (
    select (item->>'id')::uuid as id, (item->>'parent_id')::uuid as parent_id, ord
    from jsonb_array_elements(items) with ordinality as source(item, ord)
  ),
  siblings as (
    select requested.parent_id, coalesce(min(existing.position), 1) as first_position,
      count(*) as new_count
    from requested
    left join public.ideas as existing on existing.user_id = owner
      and existing.parent_id is not distinct from requested.parent_id
      and not exists (select 1 from requested as inserted where inserted.id = existing.id)
    group by requested.parent_id
  ),
  ordered as (
    select id, parent_id,
      row_number() over (partition by parent_id order by ord) as item_number,
      count(*) over (partition by parent_id) as new_count
    from requested
  )
  update public.ideas as idea
  set position = siblings.first_position - ordered.new_count + ordered.item_number - 1
  from ordered join siblings on siblings.parent_id is not distinct from ordered.parent_id
  where idea.user_id = owner and idea.id = ordered.id;

  return public.read_ideas(owner);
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

  insert into public.ideas (id, parent_id, title, content, done, next_at, deadline, repeat_days, repeat_last_on)
  select (item->>'id')::uuid, (item->>'parent_id')::uuid, item->>'title',
    coalesce(item->>'content', ''), coalesce((item->>'done')::boolean, false), (item->>'next_at')::timestamptz,
    (item->>'deadline')::date,
    coalesce(array(select jsonb_array_elements_text(item->'repeat_days')::smallint), '{}'),
    (item->>'repeat_last_on')::date
  from jsonb_array_elements(items) with ordinality as source(item, ord)
  order by ord;
end;
$$;

commit;
