-- Equipment log, and a reason for every generator start (Aniekan, 9 Oct 2026).

-- 1. Why the generator was put on (Service, Rehearsal, … or anything typed). Older runs have none.
alter table public.generator_runs
  add column reason text check (reason is null or char_length(trim(reason)) between 2 and 120);

-- 2. Equipment: what we own, and how many are working, need repair, or are damaged/spoiled.
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  -- the unit that looks after it; null = shared / general
  unit public.unit,
  working integer not null default 0 check (working >= 0),
  needs_repair integer not null default 0 check (needs_repair >= 0),
  damaged integer not null default 0 check (damaged >= 0),
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid not null references public.members (id),
  created_at timestamptz not null default now(),
  updated_by uuid references public.members (id),
  updated_at timestamptz not null default now(),
  check (working + needs_repair + damaged > 0)
);
create unique index equipment_name_unique on public.equipment (lower(trim(name)));

-- Every add and change, with who did it, so the log reads like a history.
create table public.equipment_changes (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  changed_by uuid references public.members (id),
  changed_at timestamptz not null default now(),
  kind text not null check (kind in ('added', 'updated')),
  working integer not null,
  needs_repair integer not null,
  damaged integer not null,
  note text
);
create index equipment_changes_item on public.equipment_changes (equipment_id, changed_at desc);

create or replace function public.log_equipment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    if (new.working, new.needs_repair, new.damaged, new.notes, new.name, new.unit)
       is not distinct from (old.working, old.needs_repair, old.damaged, old.notes, old.name, old.unit) then
      return new;
    end if;
  end if;
  insert into public.equipment_changes (equipment_id, changed_by, kind, working, needs_repair, damaged, note)
  values (
    new.id, coalesce(auth.uid(), new.created_by),
    case when tg_op = 'INSERT' then 'added' else 'updated' end,
    new.working, new.needs_repair, new.damaged, new.notes
  );
  return new;
end;
$$;

-- after insert (the row must exist for the history's foreign key); before update (to stamp who/when)
create trigger equipment_log_insert after insert on public.equipment
  for each row execute function public.log_equipment_change();
create trigger equipment_log_update before update on public.equipment
  for each row execute function public.log_equipment_change();

alter table public.equipment enable row level security;
alter table public.equipment_changes enable row level security;
grant select, insert, update, delete on public.equipment to authenticated;
grant select on public.equipment_changes to authenticated;
grant all on public.equipment, public.equipment_changes to service_role;

-- Everyone approved can see the list and its history; admins (and executives) keep it up to date.
create policy "equipment: approved read" on public.equipment for select to authenticated using (public.is_approved());
create policy "equipment: admins add" on public.equipment for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());
create policy "equipment: admins edit" on public.equipment for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "equipment: admins remove" on public.equipment for delete to authenticated using (public.is_admin());
create policy "equipment changes: approved read" on public.equipment_changes for select to authenticated using (public.is_approved());
