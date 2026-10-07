-- Stage 3c: push tokens, editable reminder rules, and a send log so nothing goes out twice.

create table public.device_tokens (
  token text primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios', 'web')),
  updated_at timestamptz not null default now()
);
create index device_tokens_member on public.device_tokens (member_id);

create table public.reminder_rules (
  event_kind public.event_kind primary key,
  -- 0 = same day, 1 = the day before
  days_before smallint not null check (days_before in (0, 1)),
  send_time time not null,
  enabled boolean not null default true
);
insert into public.reminder_rules (event_kind, days_before, send_time) values
  ('sunday_service', 1, '20:00'),
  ('monday_service', 0, '14:00'),
  ('wednesday_service', 0, '14:00'),
  ('unit_meeting', 0, '12:00');

create table public.reminder_log (
  event_id uuid primary key references public.events (id) on delete cascade,
  sent_at timestamptz not null default now(),
  recipients integer not null default 0
);

alter table public.device_tokens enable row level security;
alter table public.reminder_rules enable row level security;
alter table public.reminder_log enable row level security;

grant select, insert, update, delete on public.device_tokens to authenticated;
grant select, update on public.reminder_rules to authenticated;
grant all on public.device_tokens, public.reminder_rules, public.reminder_log to service_role;

create policy "tokens: own" on public.device_tokens for all to authenticated
  using (member_id = auth.uid()) with check (member_id = auth.uid() and public.is_approved());

create policy "rules: approved read" on public.reminder_rules for select to authenticated using (public.is_approved());
create policy "rules: executives update" on public.reminder_rules for update to authenticated
  using (public.is_executive()) with check (public.is_executive());
-- reminder_log has no authenticated policies: only the server (service role) touches it.

-- A phone's token belongs to whoever signed in on it last.
create function public.claim_device_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_approved() then
    raise exception 'Not approved';
  end if;
  insert into public.device_tokens (token, member_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set member_id = auth.uid(), platform = excluded.platform, updated_at = now();
end;
$$;
grant execute on function public.claim_device_token(text, text) to authenticated;
