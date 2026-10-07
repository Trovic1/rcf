-- Stage 3b: attendance for services and unit meetings, and "I'm unavailable".

alter table public.events
  add column attendance_taken_at timestamptz,
  add column attendance_taken_by uuid references public.members (id);

create type public.attendance_status as enum ('absent', 'excused');

-- Only misses are stored: once attendance is taken, a member with no row was present.
create table public.attendance (
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  status public.attendance_status not null,
  note text check (char_length(note) <= 200),
  marked_by uuid not null references public.members (id),
  marked_at timestamptz not null default now(),
  primary key (event_id, member_id)
);

create table public.unavailability (
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null default auth.uid() references public.members (id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 2 and 200),
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);

alter table public.attendance enable row level security;
alter table public.unavailability enable row level security;

grant select, insert, update, delete on public.attendance, public.unavailability to authenticated;
grant all on public.attendance, public.unavailability to service_role;

create function public.event_is_upcoming(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events where id = eid and starts_at > now());
$$;
grant execute on function public.event_is_upcoming(uuid) to authenticated;

create policy "attendance: executives or own" on public.attendance for select to authenticated
  using (public.is_executive() or (member_id = auth.uid() and public.is_approved()));
create policy "attendance: executives write" on public.attendance for all to authenticated
  using (public.is_executive()) with check (public.is_executive());

create policy "unavailability: executives or own" on public.unavailability for select to authenticated
  using (public.is_executive() or (member_id = auth.uid() and public.is_approved()));
create policy "unavailability: own, upcoming" on public.unavailability for insert to authenticated
  with check (member_id = auth.uid() and public.is_approved() and public.event_is_upcoming(event_id));
create policy "unavailability: withdraw own or executives" on public.unavailability for delete to authenticated
  using (public.is_executive() or (member_id = auth.uid() and public.event_is_upcoming(event_id)));
