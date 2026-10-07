-- Three levels: organizer < executive < admin. Only admins manage members.
-- Units: 400L members have a fixed unit; everyone else has none (100-300L rotate weekly, 500L are not rostered).

-- Swap the guard to protect the last admin first, so the promotion below is not blocked
-- by the old last-executive rule.
create or replace function public.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.phone <> old.phone then
    raise exception 'Phone number cannot be changed';
  end if;
  if old.role = 'admin' and old.status = 'approved'
     and (new.role <> 'admin' or new.status <> 'approved')
     and not exists (
       select 1 from public.members
       where role = 'admin' and status = 'approved' and id <> old.id
     ) then
    raise exception 'At least one approved admin is required';
  end if;
  return new;
end;
$$;

-- The original first executive becomes the first admin.
update public.members set role = 'admin' where role = 'executive' and status = 'approved';

alter table public.members alter column unit drop not null;
update public.members set unit = null where level <> 400;
alter table public.members
  add constraint members_unit_only_for_400l check ((level = 400) = (unit is not null));

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members where id = auth.uid() and status = 'approved' and role = 'admin'
  );
$$;

-- Executive powers (roster, announcements) are held by executives and admins.
create or replace function public.is_executive() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members where id = auth.uid() and status = 'approved' and role in ('executive', 'admin')
  );
$$;

grant execute on function public.is_admin() to authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members (id, full_name, phone, unit, level)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'phone',
    nullif(new.raw_user_meta_data ->> 'unit', '')::public.unit,
    (new.raw_user_meta_data ->> 'level')::smallint
  );
  return new;
end;
$$;

drop policy "members: executives update" on public.members;
create policy "members: admins update" on public.members
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
