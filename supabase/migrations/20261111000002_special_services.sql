-- Special services: admins add them to a week on any day; members serve in their unit for that week,
-- like Monday and Wednesday. Reminders, "starts now", attendance and "can't make it" work as for any event.

-- Optional name shown instead of "Special Service" (e.g. "Thanksgiving Service").
alter table public.events
  add column title text check (title is null or length(btrim(title)) between 1 and 60);

-- A week can have several special services; the regular kinds stay one per week.
alter table public.events drop constraint events_week_start_kind_key;
create unique index events_week_kind_once on public.events (week_start, kind) where kind <> 'special_service';

-- A special service must fall inside its week (Sunday to Saturday, Lagos time).
alter table public.events add constraint events_special_in_week check (
  kind <> 'special_service'
  or (week_start is not null and (starts_at at time zone 'Africa/Lagos')::date between week_start and week_start + 6)
);

insert into public.reminder_rules (event_kind, days_before, send_time)
values ('special_service', 0, '14:00')
on conflict (event_kind) do nothing;
