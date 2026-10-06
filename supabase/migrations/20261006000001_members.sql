create type public.unit as enum ('sound', 'stage', 'multimedia', 'power');
create type public.member_role as enum ('organizer', 'executive');
create type public.member_status as enum ('pending', 'approved', 'deactivated');

create table public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 80),
  phone text not null unique check (phone ~ '^\+234[0-9]{10}$'),
  unit public.unit not null,
  level smallint not null check (level in (100, 200, 300, 400, 500)),
  role public.member_role not null default 'organizer',
  status public.member_status not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.members enable row level security;

-- Helpers used by every later table's policies.
create function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'approved');
$$;

create function public.is_executive() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members where id = auth.uid() and status = 'approved' and role = 'executive'
  );
$$;

-- Create the member row from sign-up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members (id, full_name, phone, unit, level)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'phone',
    (new.raw_user_meta_data ->> 'unit')::public.unit,
    (new.raw_user_meta_data ->> 'level')::smallint
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Guard rules that apply even to executives.
create function public.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.phone <> old.phone then
    raise exception 'Phone number cannot be changed';
  end if;
  if old.role = 'executive' and old.status = 'approved'
     and (new.role <> 'executive' or new.status <> 'approved')
     and not exists (
       select 1 from public.members
       where role = 'executive' and status = 'approved' and id <> old.id
     ) then
    raise exception 'At least one approved executive is required';
  end if;
  return new;
end;
$$;

create trigger guard_member_update
  before update on public.members
  for each row execute function public.guard_member_update();

-- New tables are not auto-exposed to the Data API, so grant explicitly. RLS still decides which rows.
grant usage on schema public to authenticated;
grant select, update on public.members to authenticated;
grant execute on function public.is_approved() to authenticated;
grant execute on function public.is_executive() to authenticated;
grant all on public.members to service_role;

-- Policies
create policy "members: read own row" on public.members
  for select to authenticated using (id = auth.uid());

create policy "members: approved members read all" on public.members
  for select to authenticated using (public.is_approved());

create policy "members: executives update" on public.members
  for update to authenticated using (public.is_executive()) with check (public.is_executive());
