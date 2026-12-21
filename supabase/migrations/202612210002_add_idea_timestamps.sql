begin;

alter table public.ideas
  add column created_at timestamptz,
  add column updated_at timestamptz,
  add column completed_at timestamptz,
  add constraint ideas_completed_at_requires_done check (done or completed_at is null);

-- Set defaults separately so existing rows keep their unknown timestamps.
alter table public.ideas
  alter column created_at set default statement_timestamp(),
  alter column updated_at set default statement_timestamp();

comment on column public.ideas.created_at is 'First cloud save, including imports. Unknown for rows saved before timestamp tracking.';
comment on column public.ideas.updated_at is 'Most recent cloud save that created the row or changed its title, content, or completion status.';
comment on column public.ideas.completed_at is 'Most recent transition to done while the item is still done. Unknown if the item was saved as already done.';

create function public.set_idea_timestamps()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  if old.done is distinct from new.done then
    new.completed_at := case when new.done then new.updated_at end;
  end if;
  return new;
end;
$$;

create trigger set_idea_timestamps
  before update of title, content, done on public.ideas
  for each row
  when ((old.title, old.content, old.done) is distinct from (new.title, new.content, new.done))
  execute function public.set_idea_timestamps();

revoke execute on function public.set_idea_timestamps() from public, anon, authenticated;

create or replace function public.read_ideas(owner uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'parent_id', parent_id, 'title', title, 'content', content, 'done', done,
    'created_at', created_at, 'updated_at', updated_at, 'completed_at', completed_at
  ) order by position), '[]'::jsonb)
  from public.ideas
  where user_id = owner and user_id = (select auth.uid());
$$;

commit;
