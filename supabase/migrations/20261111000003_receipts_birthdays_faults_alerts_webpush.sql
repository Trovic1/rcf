-- Read receipts + nudge, birthdays, fault reports, generator service / monthly report alerts, web push (iPhone).

-- 1. Read receipts: executives and admins see who each announcement went to and who has read it.
create policy "reads: executives read" on public.announcement_reads for select to authenticated
  using (public.is_executive());
grant select on public.announcement_recipients to authenticated;
create policy "recipients: executives read" on public.announcement_recipients for select to authenticated
  using (public.is_executive());
-- when the last "please read this" nudge went out (one per hour at most; set by the reminders service)
alter table public.announcements add column nudged_at timestamptz;

-- 2. Birthdays: day and month only (no year). Optional.
alter table public.members
  add column birth_month smallint,
  add column birth_day smallint,
  add constraint members_birthday_valid check (
    (birth_month is null) = (birth_day is null)
    and (birth_month is null or (
      birth_month between 1 and 12
      and birth_day between 1 and (array[31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])[birth_month]
    ))
  );

-- Members can't update their own row directly (admins manage members), so they set their birthday here.
create function public.set_my_birthday(p_month integer, p_day integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  update public.members set birth_month = p_month, birth_day = p_day where id = auth.uid();
end;
$$;
revoke execute on function public.set_my_birthday(integer, integer) from public, anon;
grant execute on function public.set_my_birthday(integer, integer) to authenticated;

-- Sign-up can include the birthday.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := new.raw_user_meta_data ->> 'phone';
begin
  if v_phone is null or lower(new.email) <> ltrim(v_phone, '+') || '@phone.rcfmedia.app' then
    raise exception 'Phone number does not match this sign-in';
  end if;
  insert into public.members (id, full_name, phone, unit, level, birth_month, birth_day)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    v_phone,
    nullif(new.raw_user_meta_data ->> 'unit', '')::public.unit,
    (new.raw_user_meta_data ->> 'level')::smallint,
    nullif(new.raw_user_meta_data ->> 'birth_month', '')::smallint,
    nullif(new.raw_user_meta_data ->> 'birth_day', '')::smallint
  );
  return new;
end;
$$;

-- One birthday push per member per year.
create table public.birthday_log (
  member_id uuid not null references public.members (id) on delete cascade,
  year smallint not null,
  sent_at timestamptz not null default now(),
  recipients integer not null default 0,
  primary key (member_id, year)
);
alter table public.birthday_log enable row level security;
grant all on public.birthday_log to service_role;

-- 3. Fault reports: any member reports something broken (optionally with a photo); executives/admins fix it.
create table public.fault_reports (
  id uuid primary key default gen_random_uuid(),
  reported_by uuid not null default auth.uid() references public.members (id),
  equipment_id uuid references public.equipment (id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 80),
  details text check (details is null or char_length(details) <= 500),
  photo_path text,
  status text not null default 'open' check (status in ('open', 'fixed')),
  fixed_by uuid references public.members (id),
  fixed_at timestamptz,
  -- set by the reminders service when it has told the executives/admins
  admins_notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index fault_reports_open on public.fault_reports (status, created_at desc);

-- Who fixed it and when are stamped, not typed; the report itself can't be rewritten.
create function public.stamp_fault_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.reported_by := old.reported_by;
    new.created_at := old.created_at;
    new.title := old.title;
    new.details := old.details;
    new.photo_path := old.photo_path;
    new.admins_notified_at := old.admins_notified_at;
  end if;
  if new.status = 'fixed' and old.status <> 'fixed' then
    new.fixed_by := coalesce(auth.uid(), new.fixed_by);
    new.fixed_at := now();
  elsif new.status = 'open' then
    new.fixed_by := null;
    new.fixed_at := null;
  else
    new.fixed_by := old.fixed_by;
    new.fixed_at := old.fixed_at;
  end if;
  return new;
end;
$$;
create trigger fault_reports_stamp before update on public.fault_reports
  for each row execute function public.stamp_fault_status();

alter table public.fault_reports enable row level security;
grant select, insert, update, delete on public.fault_reports to authenticated;
grant all on public.fault_reports to service_role;

create policy "faults: approved read" on public.fault_reports for select to authenticated using (public.is_approved());
create policy "faults: approved report" on public.fault_reports for insert to authenticated
  with check (
    public.is_approved() and reported_by = auth.uid() and status = 'open'
    and fixed_by is null and fixed_at is null and admins_notified_at is null
  );
create policy "faults: executives update" on public.fault_reports for update to authenticated
  using (public.is_executive()) with check (public.is_executive());
create policy "faults: executives delete" on public.fault_reports for delete to authenticated using (public.is_executive());

-- Fault photos: private bucket, each member uploads into their own folder.
insert into storage.buckets (id, name, public) values ('faults', 'faults', false) on conflict (id) do nothing;
create policy "faults: members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'faults' and public.is_approved() and (storage.foldername(name))[1] = auth.uid()::text);
create policy "faults: approved read photos" on storage.objects for select to authenticated
  using (bucket_id = 'faults' and public.is_approved());

-- 4. Generator service and monthly report pushes go out once each (service-role only).
create table public.service_alert_log (
  -- the last oil change/servicing the count started from ('initial' before the first one)
  cycle text not null,
  stage text not null check (stage in ('soon', 'overdue')),
  sent_at timestamptz not null default now(),
  recipients integer not null default 0,
  primary key (cycle, stage)
);
create table public.monthly_report_log (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  sent_at timestamptz not null default now(),
  recipients integer not null default 0
);
alter table public.service_alert_log enable row level security;
alter table public.monthly_report_log enable row level security;
grant all on public.service_alert_log, public.monthly_report_log to service_role;

-- 5. Web push (the website on iPhone and other browsers): the token is the push endpoint, with its keys.
delete from public.device_tokens where platform = 'web';
alter table public.device_tokens
  add column web_p256dh text,
  add column web_auth text,
  add constraint device_tokens_web_keys check (platform <> 'web' or (web_p256dh is not null and web_auth is not null));

create function public.claim_web_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_approved() then
    raise exception 'Not approved';
  end if;
  if p_endpoint !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Invalid push subscription';
  end if;
  insert into public.device_tokens (token, member_id, platform, web_p256dh, web_auth, updated_at)
  values (p_endpoint, auth.uid(), 'web', p_p256dh, p_auth, now())
  on conflict (token) do update
    set member_id = auth.uid(), platform = 'web', web_p256dh = excluded.web_p256dh, web_auth = excluded.web_auth, updated_at = now();
end;
$$;
revoke execute on function public.claim_web_push(text, text, text) from public, anon;
grant execute on function public.claim_web_push(text, text, text) to authenticated;
