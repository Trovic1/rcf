-- Fixes from the deep bug scan (9 Oct 2026).

-- 1. Generator times come from phones, whose clocks can be wrong. A start in the future becomes now;
--    a stop earlier than its start becomes the start (instead of the stop being refused and the run left open).
create or replace function public.fix_run_times() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.started_at > now() + interval '2 minutes' then
    new.started_at := now();
  end if;
  if new.stopped_at is not null then
    if new.stopped_at > now() + interval '2 minutes' then
      new.stopped_at := now();
    end if;
    if new.stopped_at < new.started_at then
      new.stopped_at := new.started_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger generator_runs_fix_times before insert or update on public.generator_runs
  for each row execute function public.fix_run_times();

-- 2. A run's details lock 24 hours after it was logged, even for its owner while it is still running:
--    after that (or for someone else's run) it can only be stopped.
create or replace function public.guard_power_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.created_at is distinct from old.created_at or new.client_id is distinct from old.client_id then
    raise exception 'This entry''s history cannot be changed';
  end if;
  if tg_table_name = 'generator_runs' then
    if new.started_by is distinct from old.started_by then
      raise exception 'This entry''s history cannot be changed';
    end if;
    if (old.started_by <> auth.uid() or old.created_at <= now() - interval '24 hours')
      and (to_jsonb(new) - 'stopped_at' - 'stopped_by') <> (to_jsonb(old) - 'stopped_at' - 'stopped_by') then
      raise exception 'You can only stop this run';
    end if;
    if new.stopped_by is distinct from old.stopped_by and new.stopped_by is distinct from auth.uid() then
      raise exception 'Record the stop as yourself';
    end if;
  elsif new.created_by is distinct from old.created_by then
    raise exception 'This entry''s history cannot be changed';
  end if;
  return new;
end;
$$;

-- 3. Who each announcement was sent to, recorded when it goes out. Members keep seeing what they were sent,
--    even after the weekly roster moves them to another unit; pushed_at lets a failed send resume
--    without pushing anyone twice. Service role only.
create table public.announcement_recipients (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  pushed_at timestamptz,
  primary key (announcement_id, member_id)
);
alter table public.announcement_recipients enable row level security;
grant all on public.announcement_recipients to service_role;

create function public.was_sent_to_me(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.announcement_recipients where announcement_id = p_id and member_id = auth.uid());
$$;
create function public.has_recipients(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.announcement_recipients where announcement_id = p_id);
$$;
revoke execute on function public.was_sent_to_me(uuid) from public, anon;
revoke execute on function public.has_recipients(uuid) from public, anon;
grant execute on function public.was_sent_to_me(uuid) to authenticated;
grant execute on function public.has_recipients(uuid) to authenticated;

drop policy "announcements: read" on public.announcements;
create policy "announcements: read" on public.announcements for select to authenticated
  using (
    public.is_executive()
    or (
      public.is_approved() and sent_at is not null and (
        audience_units is null
        or public.was_sent_to_me(id)
        -- announcements sent before recipients were recorded: the old rule
        or (not public.has_recipients(id) and audience_units && public.my_units())
      )
    )
  );

-- 4. "Can't make it" tells the 500L once per member and service. Service role only.
create table public.unavailable_notices (
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
alter table public.unavailable_notices enable row level security;
grant all on public.unavailable_notices to service_role;

-- 5. Duplicate announcements: same title, message, audience AND send time (within 10 minutes), so scheduling
--    the same text for two different days is fine. The lock makes two simultaneous taps wait for each other.
create or replace function public.guard_duplicate_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('announcement:' || lower(trim(new.title))));
  if exists (
    select 1 from public.announcements a
    where lower(trim(a.title)) = lower(trim(new.title))
      and trim(a.body) = trim(new.body)
      and a.audience_units is not distinct from new.audience_units
      and a.created_at > now() - interval '10 minutes'
      and abs(extract(epoch from (a.send_at - new.send_at))) < 600
  ) then
    raise exception 'This announcement was already sent a few minutes ago';
  end if;
  return new;
end;
$$;

-- 6. Two admins demoting each other at the same moment can't leave nobody in charge.
create or replace function public.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.phone <> old.phone then
    raise exception 'Phone number cannot be changed';
  end if;
  if new.level <> old.level then
    raise exception 'Level cannot be changed';
  end if;
  if old.role in ('admin', 'executive') and old.status = 'approved'
     and (new.role not in ('admin', 'executive') or new.status <> 'approved') then
    perform pg_advisory_xact_lock(hashtext('last-admin'));
    if not exists (
      select 1 from public.members
      where role in ('admin', 'executive') and status = 'approved' and id <> old.id
    ) then
      raise exception 'At least one approved admin is required';
    end if;
  end if;
  return new;
end;
$$;
