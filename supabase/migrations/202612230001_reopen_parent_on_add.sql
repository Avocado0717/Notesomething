begin;

create or replace function public.create_ideas(owner uuid, items jsonb)
returns jsonb
-- Position writes are confined to the RPC, as in move_idea.
language plpgsql security definer set search_path = ''
as $$
declare
  inserted_ids uuid[];
  has_scheduling boolean;
begin
  if owner is null or owner is distinct from auth.uid() then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 43701));

  select exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.ideas'::regclass and attname = 'deadline' and not attisdropped
  ) into has_scheduling;

  if has_scheduling then
    with inserted as (
      insert into public.ideas (user_id, id, parent_id, title, content, deadline, repeat_days, repeat_last_on)
      select owner, (item->>'id')::uuid, (item->>'parent_id')::uuid, item->>'title',
        coalesce(item->>'content', ''), (item->>'deadline')::date,
        coalesce(array(select jsonb_array_elements_text(item->'repeat_days')::smallint), '{}'),
        (item->>'repeat_last_on')::date
      from jsonb_array_elements(items) with ordinality as source(item, ord)
      order by ord
      on conflict (user_id, id) do nothing
      returning id
    ) select array_agg(id) into inserted_ids from inserted;
  else
    with inserted as (
      insert into public.ideas (user_id, id, parent_id, title, content)
      select owner, (item->>'id')::uuid, (item->>'parent_id')::uuid, item->>'title',
        coalesce(item->>'content', '')
      from jsonb_array_elements(items) with ordinality as source(item, ord)
      order by ord
      on conflict (user_id, id) do nothing
      returning id
    ) select array_agg(id) into inserted_ids from inserted;
  end if;

  -- Start with inserted rows so retrying an existing batch does not reopen completed tasks.
  with recursive ancestors(id) as (
    select parent_id from public.ideas
    where user_id = owner and id = any(inserted_ids) and parent_id is not null
    union
    select idea.parent_id from public.ideas as idea
    join ancestors on idea.id = ancestors.id
    where idea.user_id = owner and idea.parent_id is not null
  )
  update public.ideas as idea
  set done = false
  from ancestors
  where idea.user_id = owner and idea.id = ancestors.id and idea.done;

  if has_scheduling and inserted_ids is not null then
    with requested as (
      select (item->>'id')::uuid as id, (item->>'parent_id')::uuid as parent_id, min(ord) as ord
      from jsonb_array_elements(items) with ordinality as source(item, ord)
      where (item->>'id')::uuid = any(inserted_ids)
      group by 1, 2
    ),
    siblings as (
      select requested.parent_id, coalesce(min(existing.position), 1) as first_position
      from requested
      left join public.ideas as existing on existing.user_id = owner
        and existing.parent_id is not distinct from requested.parent_id
        and not (existing.id = any(inserted_ids))
      group by requested.parent_id
    ),
    ordered as (
      select idea.id, idea.parent_id,
        row_number() over (partition by idea.parent_id order by requested.ord) as item_number,
        count(*) over (partition by idea.parent_id) as new_count
      from requested join public.ideas as idea using (id)
      where idea.user_id = owner and idea.parent_id is not distinct from requested.parent_id
    )
    update public.ideas as idea
    set position = siblings.first_position - ordered.new_count + ordered.item_number - 1
    from ordered join siblings on siblings.parent_id is not distinct from ordered.parent_id
    where idea.user_id = owner and idea.id = ordered.id;
  end if;

  return public.read_ideas(owner);
end;
$$;

commit;
