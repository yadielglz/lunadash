-- Simplify Staff Equipment to match standard LunaDash store tables:
-- no separate inventory keys, one-time setup codes, or 6-digit manager PIN enrollment.

do $$
begin
  if to_regclass('public.store_access_codes') is not null then
    drop trigger if exists revoke_manager_role_change on public.store_access_codes;
    drop trigger if exists revoke_manager_deleted_access on public.store_access_codes;
  end if;
  if to_regclass('public.store_access_assignments') is not null then
    drop trigger if exists revoke_manager_store_assignment_change on public.store_access_assignments;
  end if;
end $$;

drop function if exists public.manage_staff_equipment_session(text, text, jsonb);
drop function if exists public.manage_staff_equipment(text, text, jsonb);
drop function if exists public.lunadash_manager_login(text, text, text);
drop function if exists public.lunadash_manager_logout(text);
drop schema if exists lunadash_manager cascade;

create table if not exists public.staff_equipment (
  id uuid primary key default gen_random_uuid(),
  store_id text not null,
  employee_name text check (char_length(employee_name) between 1 and 120),
  remo_serial text check (remo_serial ~ '^[A-Z0-9]{1,40}$'),
  mobi_serial text check (mobi_serial ~ '^[0-9]{3}-[0-9]{3}-[0-9]{3}$'),
  revision integer not null default 1,
  check (remo_serial is not null or mobi_serial is not null),
  unique (store_id, remo_serial),
  unique (store_id, mobi_serial)
);

alter table public.staff_equipment drop constraint if exists staff_equipment_store_id_fkey;
drop table if exists public.staff_equipment_access;

create index if not exists staff_equipment_store_idx on public.staff_equipment (store_id);

grant select, insert, update, delete on table public.staff_equipment to anon, authenticated;
alter table public.staff_equipment enable row level security;
drop policy if exists "public" on public.staff_equipment;
create policy "public" on public.staff_equipment for all using (true) with check (true);
