-- Pilot feedback (Aniekan, 8 Oct 2026).

-- 1. Every executive is an admin (not every admin is an executive): both get the admin powers.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members where id = auth.uid() and status = 'approved' and role in ('admin', 'executive')
  );
$$;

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
     and (new.role not in ('admin', 'executive') or new.status <> 'approved')
     and not exists (
       select 1 from public.members
       where role in ('admin', 'executive') and status = 'approved' and id <> old.id
     ) then
    raise exception 'At least one approved admin is required';
  end if;
  return new;
end;
$$;

create or replace function public.can_log_power() returns boolean
language sql stable security definer set search_path = '' as $$
  with me as (
    select id, role, unit from public.members where id = auth.uid() and status = 'approved'
  ), this_week as (
    select ((now() at time zone 'Africa/Lagos')::date - extract(dow from (now() at time zone 'Africa/Lagos'))::int) as ws
  )
  select exists (select 1 from me where role in ('admin', 'executive') or unit = 'power')
    or exists (
      select 1 from public.roster_assignments a
      join public.roster_weeks w on w.week_start = a.week_start and w.status = 'published'
      join this_week t on t.ws = a.week_start
      join me on me.id = a.member_id
      where a.unit = 'power'
    );
$$;

-- 2. The 12-hour generator alert goes out once per run.
alter table public.generator_runs add column long_run_alerted_at timestamptz;

-- 3. "Service starts now" pushes, logged apart from the advance reminder (service role only).
create table public.start_reminder_log (
  event_id uuid primary key references public.events (id) on delete cascade,
  sent_at timestamptz not null default now(),
  recipients integer not null default 0
);
alter table public.start_reminder_log enable row level security;
grant all on public.start_reminder_log to service_role;

-- 4. The same announcement (title, message and audience) can't be posted twice within ten minutes,
--    so a double tap or a retry after a weak signal doesn't send it twice. An edited one goes through.
create or replace function public.guard_duplicate_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.announcements a
    where lower(trim(a.title)) = lower(trim(new.title))
      and trim(a.body) = trim(new.body)
      and a.audience_units is not distinct from new.audience_units
      and a.created_at > now() - interval '10 minutes'
  ) then
    raise exception 'This announcement was already sent a few minutes ago';
  end if;
  return new;
end;
$$;

create trigger announcements_no_duplicates before insert on public.announcements
  for each row execute function public.guard_duplicate_announcement();
