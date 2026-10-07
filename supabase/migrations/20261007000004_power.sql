-- Stage 2: generator runs, fuel purchases, maintenance, settings, receipt photos.

-- Who may log power entries. Interim rule until the Stage 3 roster adds "on Power duty this week":
-- admins, plus approved members whose fixed unit is Power.
create function public.can_log_power() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where id = auth.uid() and status = 'approved' and (role = 'admin' or unit = 'power')
  );
$$;
grant execute on function public.can_log_power() to authenticated;

create type public.maintenance_kind as enum ('oil_change', 'servicing', 'repair');

create table public.generator_runs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  started_at timestamptz not null,
  stopped_at timestamptz,
  started_by uuid not null references public.members (id),
  stopped_by uuid references public.members (id),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  check (stopped_at is null or stopped_at >= started_at)
);
-- Only one run may be open at a time.
create unique index generator_runs_one_open on public.generator_runs ((true)) where stopped_at is null;
create index generator_runs_started_at on public.generator_runs (started_at desc);

create table public.fuel_purchases (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  purchased_at timestamptz not null,
  litres numeric(7, 2) not null check (litres > 0),
  cost_naira numeric(12, 2) not null check (cost_naira >= 0),
  bought_by uuid not null references public.members (id),
  receipt_path text,
  created_by uuid not null default auth.uid() references public.members (id),
  created_at timestamptz not null default now()
);
create index fuel_purchases_purchased_at on public.fuel_purchases (purchased_at desc);

create table public.maintenance (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  done_at timestamptz not null,
  kind public.maintenance_kind not null,
  cost_naira numeric(12, 2) not null default 0 check (cost_naira >= 0),
  notes text check (char_length(notes) <= 500),
  created_by uuid not null default auth.uid() references public.members (id),
  created_at timestamptz not null default now()
);
create index maintenance_done_at on public.maintenance (done_at desc);

create table public.settings (
  id smallint primary key default 1 check (id = 1),
  service_interval_hours integer not null default 100 check (service_interval_hours between 10 and 2000),
  fuel_price_per_litre numeric(10, 2) check (fuel_price_per_litre >= 0)
);
insert into public.settings (id) values (1);

alter table public.generator_runs enable row level security;
alter table public.fuel_purchases enable row level security;
alter table public.maintenance enable row level security;
alter table public.settings enable row level security;

grant select, insert, update, delete on public.generator_runs, public.fuel_purchases, public.maintenance to authenticated;
grant select, update on public.settings to authenticated;
grant all on public.generator_runs, public.fuel_purchases, public.maintenance, public.settings to service_role;

-- Reading: every approved member.
create policy "runs: approved read" on public.generator_runs for select to authenticated using (public.is_approved());
create policy "fuel: approved read" on public.fuel_purchases for select to authenticated using (public.is_approved());
create policy "maintenance: approved read" on public.maintenance for select to authenticated using (public.is_approved());
create policy "settings: approved read" on public.settings for select to authenticated using (public.is_approved());

-- Writing: loggers act as themselves.
create policy "runs: loggers start" on public.generator_runs for insert to authenticated
  with check (public.can_log_power() and started_by = auth.uid());
create policy "fuel: loggers add" on public.fuel_purchases for insert to authenticated
  with check (public.can_log_power() and created_by = auth.uid());
create policy "maintenance: loggers add" on public.maintenance for insert to authenticated
  with check (public.can_log_power() and created_by = auth.uid());

-- Editing: admins always; loggers their own entries for 24 hours. Any logger may stop an open run.
create policy "runs: edit" on public.generator_runs for update to authenticated
  using (
    public.is_admin()
    or (public.can_log_power() and (stopped_at is null or (started_by = auth.uid() and created_at > now() - interval '24 hours')))
  )
  with check (public.is_admin() or public.can_log_power());
create policy "fuel: edit" on public.fuel_purchases for update to authenticated
  using (public.is_admin() or (public.can_log_power() and created_by = auth.uid() and created_at > now() - interval '24 hours'))
  with check (public.is_admin() or public.can_log_power());
create policy "maintenance: edit" on public.maintenance for update to authenticated
  using (public.is_admin() or (public.can_log_power() and created_by = auth.uid() and created_at > now() - interval '24 hours'))
  with check (public.is_admin() or public.can_log_power());

create policy "runs: delete" on public.generator_runs for delete to authenticated
  using (public.is_admin() or (public.can_log_power() and started_by = auth.uid() and created_at > now() - interval '24 hours'));
create policy "fuel: delete" on public.fuel_purchases for delete to authenticated
  using (public.is_admin() or (public.can_log_power() and created_by = auth.uid() and created_at > now() - interval '24 hours'));
create policy "maintenance: delete" on public.maintenance for delete to authenticated
  using (public.is_admin() or (public.can_log_power() and created_by = auth.uid() and created_at > now() - interval '24 hours'));

create policy "settings: admins update" on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Receipt photos: private bucket.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;
create policy "receipts: loggers upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.can_log_power());
create policy "receipts: approved read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_approved());
