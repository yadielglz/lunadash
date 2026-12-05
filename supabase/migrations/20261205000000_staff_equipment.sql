create table public.staff_equipment_access (
  store_id text primary key,
  key_hash bytea not null check (octet_length(key_hash) = 32)
);

create table public.staff_equipment (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references public.staff_equipment_access (store_id),
  employee_name text check (char_length(employee_name) between 1 and 120),
  remo_serial text check (remo_serial ~ '^[A-Z0-9]{1,40}$'),
  mobi_serial text check (mobi_serial ~ '^[0-9]{3}-[0-9]{3}-[0-9]{3}$'),
  revision integer not null default 1,
  check (remo_serial is not null or mobi_serial is not null),
  unique (store_id, remo_serial),
  unique (store_id, mobi_serial)
);

alter table public.staff_equipment enable row level security;
alter table public.staff_equipment_access enable row level security;
revoke all on public.staff_equipment, public.staff_equipment_access from public, anon, authenticated;

-- LunaDash uses store PINs without a Supabase Auth session. Use a separate
-- high-entropy store key since the legacy access tables are client-accessible.
create function public.manage_staff_equipment(
  p_store_id text,
  p_key text,
  p_entry jsonb default null
)
returns setof public.staff_equipment
language plpgsql
security definer
set search_path = ''
as $$
declare
  equipment_id uuid;
  previous_revision integer;
  employee text;
  remo text;
  mobi text;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or not exists (
    select 1 from public.staff_equipment_access
    where store_id = p_store_id and key_hash = pg_catalog.sha256(pg_catalog.convert_to(p_key, 'UTF8'))
  ) then
    raise exception using errcode = '42501', message = 'The inventory key is invalid or has not been set up for this store.';
  end if;

  if p_entry is not null then
    equipment_id := (p_entry ->> 'id')::uuid;
    previous_revision := (p_entry ->> 'revision')::integer;
    employee := nullif(trim(p_entry ->> 'employee_name'), '');
    remo := nullif(upper(trim(p_entry ->> 'remo_serial')), '');
    mobi := nullif(trim(p_entry ->> 'mobi_serial'), '');

    if previous_revision is null then
      insert into public.staff_equipment (id, store_id, employee_name, remo_serial, mobi_serial)
      values (equipment_id, p_store_id, employee, remo, mobi)
      on conflict (id) do nothing;
      if not found and not exists (
        select 1 from public.staff_equipment
        where id = equipment_id and store_id = p_store_id
          and employee_name is not distinct from employee
          and remo_serial is not distinct from remo
          and mobi_serial is not distinct from mobi
      ) then
        raise exception 'This entry already exists. Refresh the inventory before trying again.';
      end if;
    else
      update public.staff_equipment
      set employee_name = employee, remo_serial = remo, mobi_serial = mobi, revision = revision + 1
      where id = equipment_id and store_id = p_store_id and revision = previous_revision;
      if not found then
        raise exception 'This entry changed. Refresh the inventory before editing it again.';
      end if;
    end if;
  end if;

  return query
    select equipment.* from public.staff_equipment as equipment
    where equipment.store_id = p_store_id
    order by equipment.employee_name nulls last, equipment.id;
exception
  when unique_violation then
    raise exception 'A device with that serial number is already in this store’s inventory.';
end;
$$;

revoke all on function public.manage_staff_equipment(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.manage_staff_equipment(text, text, jsonb) to anon, authenticated;
