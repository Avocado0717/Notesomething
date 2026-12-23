begin;

create function public.set_idea_done(owner uuid, item_id uuid, completed boolean)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  parent uuid;
  ancestor uuid;
begin
  if owner is null or owner is distinct from auth.uid() then
    raise insufficient_privilege;
  end if;
  if completed is null then
    raise exception 'Missing completion state' using errcode = '22023';
  end if;

  -- Use the same lock as create, move, and trash so the active hierarchy stays stable.
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 43701));
  select parent_id into strict parent from public.ideas
    where user_id = owner and id = item_id and deleted_at is null;
  if public.has_trashed_ancestor(owner, parent) then
    raise exception 'Restore the task before completing it' using errcode = '22023';
  end if;

  update public.ideas set done = completed
    where user_id = owner and id = item_id and done is distinct from completed;

  while completed and parent is not null loop
    exit when exists (
      select 1 from public.ideas
      where user_id = owner and parent_id = parent and deleted_at is null and not done
    );
    select parent_id into strict ancestor from public.ideas where user_id = owner and id = parent;
    update public.ideas set done = true where user_id = owner and id = parent and not done;
    parent := ancestor;
  end loop;

  return public.read_idea_rows(owner, true);
end;
$$;

revoke execute on function public.set_idea_done(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_idea_done(uuid, uuid, boolean) to authenticated;

commit;
