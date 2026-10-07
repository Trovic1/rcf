-- A member's level is fixed once they sign up; nobody (admins included) can change it in the app.
create or replace function public.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.phone <> old.phone then
    raise exception 'Phone number cannot be changed';
  end if;
  if new.level <> old.level then
    raise exception 'Level cannot be changed';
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
