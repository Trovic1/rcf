-- Stage 3a: weekly roster (Sunday -> Wednesday), events, Power-duty logging.

alter table public.settings
  add column sunday_service_time time not null default '06:40',
  add column weekday_service_time time not null default '18:00',
  add column meeting_time time not null default '17:00';

create type public.roster_status as enum ('draft', 'published');
create type public.event_kind as enum ('sunday_service', 'monday_service', 'wednesday_service', 'unit_meeting');

create table public.roster_weeks (
  week_start date primary key check (extract(dow from week_start) = 0),
  status public.roster_status not null default 'draft',
  created_by uuid not null references public.members (id),
  published_by uuid references public.members (id),
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.roster_assignments (
  week_start date not null references public.roster_weeks (week_start) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  -- null for members who serve anywhere (500L)
  unit public.unit,
  -- at Northgate for that Sunday's service instead of their unit
  northgate boolean not null default false,
  primary key (week_start, member_id)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  week_start date references public.roster_weeks (week_start) on delete cascade,
  kind public.event_kind not null,
  starts_at timestamptz not null,
  unique (week_start, kind)
);
create index events_starts_at on public.events (starts_at);

alter table public.roster_weeks enable row level security;
alter table public.roster_assignments enable row level security;
alter table public.events enable row level security;

grant select, insert, update, delete on public.roster_weeks, public.roster_assignments, public.events to authenticated;
grant all on public.roster_weeks, public.roster_assignments, public.events to service_role;

create function public.week_is_visible(ws date) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_executive()
    or (public.is_approved() and exists (select 1 from public.roster_weeks w where w.week_start = ws and w.status = 'published'));
$$;
grant execute on function public.week_is_visible(date) to authenticated;

-- Drafts are visible to executives and admins only.
create policy "weeks: read" on public.roster_weeks for select to authenticated using (public.week_is_visible(week_start));
create policy "assignments: read" on public.roster_assignments for select to authenticated using (public.week_is_visible(week_start));
create policy "events: read" on public.events for select to authenticated using (week_start is null and public.is_approved() or public.week_is_visible(week_start));

create policy "weeks: executives write" on public.roster_weeks for all to authenticated
  using (public.is_executive()) with check (public.is_executive());
create policy "assignments: executives write" on public.roster_assignments for all to authenticated
  using (public.is_executive()) with check (public.is_executive());
create policy "events: executives write" on public.events for all to authenticated
  using (public.is_executive()) with check (public.is_executive());

-- Power logging: admins, 400L Power unit, or whoever is on Power in this week's published roster.
create or replace function public.can_log_power() returns boolean
language sql stable security definer set search_path = '' as $$
  with me as (
    select id, role, unit from public.members where id = auth.uid() and status = 'approved'
  ), this_week as (
    select ((now() at time zone 'Africa/Lagos')::date - extract(dow from (now() at time zone 'Africa/Lagos'))::int) as ws
  )
  select exists (select 1 from me where role = 'admin' or unit = 'power')
    or exists (
      select 1 from public.roster_assignments a
      join public.roster_weeks w on w.week_start = a.week_start and w.status = 'published'
      join this_week t on t.ws = a.week_start
      join me on me.id = a.member_id
      where a.unit = 'power'
    );
$$;
