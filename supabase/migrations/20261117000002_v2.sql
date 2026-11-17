-- OC-HUB version 2 (Nov 2026): Saturday setup, a second reminder before each event, "can't make it" needs an
-- approver's OK, and members' bio-data.

-- 1. Saturday setup at 15:00 (time per week can be changed like the meeting's).
alter table public.settings add column setup_time time not null default '15:00';

-- 2. Two reminders per event: the rule's time (now a morning reminder) and, optionally, N hours before the start.
alter table public.reminder_rules
  add column hours_before smallint check (hours_before is null or hours_before between 1 and 12);

insert into public.reminder_rules (event_kind, days_before, send_time, hours_before)
values ('setup', 0, '10:00', 3)
on conflict (event_kind) do nothing;

-- new defaults, only where the old defaults are still in place (anything changed by hand is kept)
update public.reminder_rules set send_time = '10:00' where event_kind in ('monday_service', 'wednesday_service', 'special_service') and days_before = 0 and send_time = '14:00';
update public.reminder_rules set send_time = '10:00' where event_kind = 'unit_meeting' and days_before = 0 and send_time = '12:00';
update public.reminder_rules set hours_before = 5 where event_kind in ('monday_service', 'wednesday_service', 'special_service', 'unit_meeting') and hours_before is null;

create table public.reminder2_log (
  event_id uuid primary key references public.events (id) on delete cascade,
  sent_at timestamptz not null default now(),
  recipients integer not null default 0
);
alter table public.reminder2_log enable row level security;
grant all on public.reminder2_log to service_role;

-- 3. "Can't make it" requests wait for an approver (chosen by admins with a switch on each member).
alter table public.members add column approves_absences boolean not null default false;

create function public.is_absence_approver() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'approved' and approves_absences);
$$;
grant execute on function public.is_absence_approver() to authenticated;

alter table public.unavailability
  add column status text not null default 'pending' check (status in ('pending', 'accepted', 'denied')),
  add column decided_by uuid references public.members (id),
  add column decided_at timestamptz,
  add column decision_note text check (decision_note is null or char_length(decision_note) <= 200);
-- requests made before approvals existed stand as accepted
update public.unavailability set status = 'accepted';

drop policy "unavailability: own, upcoming" on public.unavailability;
create policy "unavailability: own, upcoming" on public.unavailability for insert to authenticated
  with check (
    member_id = auth.uid() and public.is_approved() and public.event_is_upcoming(event_id)
    and status = 'pending' and decided_by is null and decided_at is null and decision_note is null
  );
drop policy "unavailability: executives or own" on public.unavailability;
create policy "unavailability: executives, approvers or own" on public.unavailability for select to authenticated
  using (public.is_executive() or public.is_absence_approver() or (member_id = auth.uid() and public.is_approved()));
-- decisions are made through the reminders service (it also tells the member), so no update policy

-- 4. Bio-data: department, date of birth, where they stay (lodge/street + gate). Everyone approved can see it.
alter table public.members
  add column department text check (department is null or char_length(trim(department)) between 2 and 80),
  add column dob date check (dob is null or (dob > '1950-01-01' and dob < '2015-01-01')),
  add column lodge text check (lodge is null or char_length(trim(lodge)) between 2 and 80),
  add column gate text check (gate is null or gate in ('south', 'north', 'west'));

-- the birthday (day + month) follows the date of birth
create function public.birthday_from_dob() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.dob is not null then
    new.birth_month := extract(month from new.dob)::smallint;
    new.birth_day := extract(day from new.dob)::smallint;
  end if;
  return new;
end;
$$;
create trigger members_birthday_from_dob before insert or update of dob on public.members
  for each row execute function public.birthday_from_dob();

create function public.set_my_biodata(p_department text, p_dob date, p_lodge text, p_gate text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  if coalesce(trim(p_department), '') = '' or p_dob is null or coalesce(trim(p_lodge), '') = '' or p_gate is null then
    raise exception 'Fill in every field';
  end if;
  update public.members
  set department = trim(p_department), dob = p_dob, lodge = trim(p_lodge), gate = p_gate
  where id = auth.uid();
end;
$$;
revoke execute on function public.set_my_biodata(text, date, text, text) from public, anon;
grant execute on function public.set_my_biodata(text, date, text, text) to authenticated;

-- sign-up includes the bio-data (the birthday is then set from the date of birth)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := new.raw_user_meta_data ->> 'phone';
begin
  if v_phone is null or lower(new.email) <> ltrim(v_phone, '+') || '@phone.rcfmedia.app' then
    raise exception 'Phone number does not match this sign-in';
  end if;
  insert into public.members (id, full_name, phone, unit, level, birth_month, birth_day, department, dob, lodge, gate)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    v_phone,
    nullif(new.raw_user_meta_data ->> 'unit', '')::public.unit,
    (new.raw_user_meta_data ->> 'level')::smallint,
    nullif(new.raw_user_meta_data ->> 'birth_month', '')::smallint,
    nullif(new.raw_user_meta_data ->> 'birth_day', '')::smallint,
    nullif(trim(new.raw_user_meta_data ->> 'department'), ''),
    nullif(new.raw_user_meta_data ->> 'dob', '')::date,
    nullif(trim(new.raw_user_meta_data ->> 'lodge'), ''),
    nullif(new.raw_user_meta_data ->> 'gate', '')
  );
  return new;
end;
$$;
