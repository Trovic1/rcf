-- Fixes from the pre-launch code review.

-- 1. A sign-up's phone must be the one its login is made from, so nobody can use the public key
--    to queue an approval under a real member's phone and name.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := new.raw_user_meta_data ->> 'phone';
begin
  if v_phone is null or lower(new.email) <> ltrim(v_phone, '+') || '@phone.rcfmedia.app' then
    raise exception 'Phone number does not match this sign-in';
  end if;
  insert into public.members (id, full_name, phone, unit, level)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    v_phone,
    nullif(new.raw_user_meta_data ->> 'unit', '')::public.unit,
    (new.raw_user_meta_data ->> 'level')::smallint
  );
  return new;
end;
$$;

-- 2. Power log entries: who made an entry and when can't be rewritten (that would dodge the 24-hour
--    lock or pin an entry on someone else). Someone else's open run may only be stopped, as yourself.
create or replace function public.guard_power_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.created_at is distinct from old.created_at or new.client_id is distinct from old.client_id then
    raise exception 'This entry''s history cannot be changed';
  end if;
  if tg_table_name = 'generator_runs' then
    if new.started_by is distinct from old.started_by then
      raise exception 'This entry''s history cannot be changed';
    end if;
    if old.started_by <> auth.uid()
      and (to_jsonb(new) - 'stopped_at' - 'stopped_by') <> (to_jsonb(old) - 'stopped_at' - 'stopped_by') then
      raise exception 'You can only stop someone else''s run';
    end if;
    if new.stopped_by is distinct from old.stopped_by and new.stopped_by is distinct from auth.uid() then
      raise exception 'Record the stop as yourself';
    end if;
  elsif new.created_by is distinct from old.created_by then
    raise exception 'This entry''s history cannot be changed';
  end if;
  return new;
end;
$$;

create trigger generator_runs_guard before update on public.generator_runs
  for each row execute function public.guard_power_entry();
create trigger fuel_purchases_guard before update on public.fuel_purchases
  for each row execute function public.guard_power_entry();
create trigger maintenance_guard before update on public.maintenance
  for each row execute function public.guard_power_entry();

-- 3. Saving a register and re-making a week's roster each happen in one transaction, so a dropped
--    connection can't leave the deletes done and the inserts missing. Row security still applies.
create or replace function public.save_register(p_event uuid, p_marks jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.attendance where event_id = p_event;
  insert into public.attendance (event_id, member_id, status, note, marked_by)
  select p_event, (m ->> 'member_id')::uuid, (m ->> 'status')::public.attendance_status, nullif(m ->> 'note', ''), auth.uid()
  from jsonb_array_elements(coalesce(p_marks, '[]'::jsonb)) as m;
  update public.events set attendance_taken_at = now(), attendance_taken_by = auth.uid() where id = p_event;
  if not found then
    raise exception 'Event not found';
  end if;
end;
$$;

create or replace function public.replace_assignments(p_week date, p_rows jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.roster_assignments where week_start = p_week;
  insert into public.roster_assignments (week_start, member_id, unit, northgate)
  select p_week, (r ->> 'member_id')::uuid, nullif(r ->> 'unit', '')::public.unit, coalesce((r ->> 'northgate')::boolean, false)
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as r;
end;
$$;

revoke execute on function public.save_register(uuid, jsonb) from public, anon;
revoke execute on function public.replace_assignments(date, jsonb) from public, anon;
grant execute on function public.save_register(uuid, jsonb) to authenticated;
grant execute on function public.replace_assignments(date, jsonb) to authenticated;
