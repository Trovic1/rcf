-- Stage 4: announcements to everyone or chosen units, sent now or scheduled, with read receipts.

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 120),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  -- null = everyone
  audience_units public.unit[] check (audience_units is null or cardinality(audience_units) > 0),
  send_at timestamptz not null default now(),
  sent_at timestamptz,
  recipients integer not null default 0,
  created_by uuid not null references public.members (id),
  created_at timestamptz not null default now()
);
create index announcements_send_at on public.announcements (send_at desc);

create table public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, member_id)
);

alter table public.announcements enable row level security;
alter table public.announcement_reads enable row level security;
grant select, insert, update, delete on public.announcements, public.announcement_reads to authenticated;
grant all on public.announcements, public.announcement_reads to service_role;

-- The units a member belongs to right now: their fixed unit, plus this week's published assignment.
create function public.my_units() returns public.unit[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct u) filter (where u is not null), '{}')
  from (
    select unit as u from public.members where id = auth.uid()
    union all
    select a.unit from public.roster_assignments a
    join public.roster_weeks w on w.week_start = a.week_start and w.status = 'published'
    where a.member_id = auth.uid()
      and a.week_start = ((now() at time zone 'Africa/Lagos')::date - extract(dow from (now() at time zone 'Africa/Lagos'))::int)
  ) s;
$$;
grant execute on function public.my_units() to authenticated;

create policy "announcements: read" on public.announcements for select to authenticated
  using (
    public.is_executive()
    or (public.is_approved() and sent_at is not null and (audience_units is null or audience_units && public.my_units()))
  );
create policy "announcements: executives write" on public.announcements for insert to authenticated
  with check (public.is_executive() and created_by = auth.uid());
create policy "announcements: executives edit" on public.announcements for update to authenticated
  using (public.is_executive()) with check (public.is_executive());
create policy "announcements: executives delete" on public.announcements for delete to authenticated
  using (public.is_executive());

create policy "reads: own" on public.announcement_reads for all to authenticated
  using (member_id = auth.uid()) with check (member_id = auth.uid() and public.is_approved());

-- Marks an announcement as sent; true only for the first caller, so it is never sent twice.
create function public.claim_announcement(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare claimed boolean;
begin
  update public.announcements set sent_at = now() where id = p_id and sent_at is null and send_at <= now()
  returning true into claimed;
  return coalesce(claimed, false);
end;
$$;
revoke execute on function public.claim_announcement(uuid) from public, anon, authenticated;
grant execute on function public.claim_announcement(uuid) to service_role;
