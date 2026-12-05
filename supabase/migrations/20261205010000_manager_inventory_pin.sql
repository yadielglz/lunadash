create schema lunadash_manager;
revoke all on schema lunadash_manager from public, anon, authenticated;
create extension if not exists pgcrypto with schema extensions;

create table lunadash_manager.accounts (
  login text primary key,
  access_id uuid not null unique,
  role text not null check (role in ('admin', 'district_manager', 'manager')),
  store_ids text[] not null,
  enabled boolean not null default true,
  pin_hash text,
  setup_hash bytea,
  setup_expires_at timestamptz,
  failed_attempts integer not null default 0,
  attempt_window timestamptz not null default now(),
  check (login ~ '^[A-Z0-9_-]{2,20}$')
);

create table lunadash_manager.sessions (
  token_hash bytea primary key,
  login text not null references lunadash_manager.accounts(login) on delete cascade,
  expires_at timestamptz not null
);

create index on lunadash_manager.sessions (login);

-- Enrollment is restricted to the database operator. The result is a one-time
-- setup code, and the account owner chooses their own PIN.
create function lunadash_manager.issue_setup_code(p_access_id uuid)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  account public.store_access_codes%rowtype;
  setup_code text := replace(gen_random_uuid()::text, '-', '');
begin
  select * into account from public.store_access_codes
  where id = p_access_id and is_active and role in ('admin', 'district_manager', 'manager');
  if not found then raise exception 'Choose an active manager account.'; end if;
  if exists (select 1 from public.store_access_codes
             where upper(dealer_code) = upper(account.dealer_code) and id <> account.id and is_active) then
    raise exception 'This manager needs a unique username before enrollment.';
  end if;
  insert into lunadash_manager.accounts (login, access_id, role, store_ids, setup_hash, setup_expires_at)
  values (upper(account.dealer_code), account.id, account.role,
    coalesce((select array_agg(store_id order by store_id) from public.store_access_assignments where access_id = account.id::text),
      array[account.store_id]),
    sha256(convert_to(setup_code, 'UTF8')), now() + interval '24 hours')
  on conflict (login) do update
    set setup_hash = excluded.setup_hash, setup_expires_at = excluded.setup_expires_at,
        role = excluded.role, store_ids = excluded.store_ids, enabled = true,
        failed_attempts = 0, attempt_window = now()
    where lunadash_manager.accounts.access_id = excluded.access_id;
  if not found then raise exception 'This username belongs to another enrolled account.'; end if;
  delete from lunadash_manager.sessions where login = upper(account.dealer_code);
  return setup_code;
end;
$$;
revoke all on function lunadash_manager.issue_setup_code(uuid) from public, anon, authenticated;

create function public.lunadash_manager_login(p_login text, p_pin text, p_setup_code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  profile lunadash_manager.accounts%rowtype;
  account public.store_access_codes%rowtype;
  session_token text;
  can_setup boolean;
begin
  select * into profile from lunadash_manager.accounts where login = upper(trim(p_login)) for update;
  if not found then return jsonb_build_object('status', 'legacy'); end if;
  select * into account from public.store_access_codes
    where id = profile.access_id and is_active and role = profile.role and upper(dealer_code) = profile.login;
  if not found or not profile.enabled then return jsonb_build_object('status', 'invalid'); end if;

  if profile.failed_attempts >= 5 and profile.attempt_window > now() - interval '30 minutes' then
    return jsonb_build_object('status', 'limited');
  end if;
  can_setup := profile.setup_expires_at > now() and profile.setup_hash is not null;
  if p_setup_code is null and profile.pin_hash is null and can_setup then
    return jsonb_build_object('status', 'setup_required');
  end if;

  if p_pin is null or p_pin !~ '^[0-9]{6}$' or
     (p_setup_code is not null and not coalesce(can_setup and p_setup_code ~ '^[0-9a-f]{32}$'
       and profile.setup_hash = sha256(convert_to(p_setup_code, 'UTF8')), false))
     or (p_setup_code is null and not coalesce(profile.pin_hash = extensions.crypt(p_pin, profile.pin_hash), false)) then
    update lunadash_manager.accounts
      set failed_attempts = case when attempt_window <= now() - interval '30 minutes' then 1 else failed_attempts + 1 end,
          attempt_window = case when attempt_window <= now() - interval '30 minutes' then now() else attempt_window end
    where login = profile.login;
    return jsonb_build_object('status', 'invalid');
  end if;

  if p_setup_code is not null then
    update lunadash_manager.accounts
      set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), setup_hash = null, setup_expires_at = null
    where login = profile.login;
    delete from lunadash_manager.sessions where login = profile.login;
    update public.store_access_codes
      set pin_hash = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
      where id = profile.access_id;
  end if;

  update lunadash_manager.accounts set failed_attempts = 0, attempt_window = now() where login = profile.login;
  delete from lunadash_manager.sessions where login = profile.login and expires_at <= now();
  session_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into lunadash_manager.sessions values (sha256(convert_to(session_token, 'UTF8')), profile.login, now() + interval '4 hours');

  return jsonb_build_object('status', 'authenticated', 'session_token', session_token,
    'access', to_jsonb(account) - 'pin_hash' || jsonb_build_object('assigned_store_ids',
        to_jsonb(profile.store_ids)));
end;
$$;
revoke all on function public.lunadash_manager_login(text, text, text) from public, anon, authenticated;
grant execute on function public.lunadash_manager_login(text, text, text) to anon, authenticated;

create function public.lunadash_manager_logout(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from lunadash_manager.sessions where token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;
revoke all on function public.lunadash_manager_logout(text) from public, anon, authenticated;
grant execute on function public.lunadash_manager_logout(text) to anon, authenticated;

-- A legacy administrative change can revoke inventory access. New grants
-- and scope changes require enrollment by a trusted database operator.
create function lunadash_manager.revoke_on_access_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'store_access_codes' then
    update lunadash_manager.accounts set enabled = false where access_id = old.id;
  elsif tg_op = 'DELETE' then
    update lunadash_manager.accounts set enabled = false where access_id::text = old.access_id;
  elsif tg_op = 'INSERT' then
    update lunadash_manager.accounts set enabled = false where access_id::text = new.access_id;
  else
    update lunadash_manager.accounts set enabled = false where access_id::text in (old.access_id, new.access_id);
  end if;
  return null;
end;
$$;
revoke all on function lunadash_manager.revoke_on_access_change() from public, anon, authenticated;

create trigger revoke_manager_role_change
after update of role, store_id, dealer_code, is_active on public.store_access_codes
for each row when (
  old.role is distinct from new.role or old.store_id is distinct from new.store_id
  or old.dealer_code is distinct from new.dealer_code or old.is_active is distinct from new.is_active
) execute function lunadash_manager.revoke_on_access_change();

create trigger revoke_manager_deleted_access
after delete on public.store_access_codes
for each row execute function lunadash_manager.revoke_on_access_change();

create trigger revoke_manager_store_assignment_change
after insert or update or delete on public.store_access_assignments
for each row execute function lunadash_manager.revoke_on_access_change();

create function public.manage_staff_equipment_session(
  p_store_id text,
  p_token text,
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
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not exists (
    select 1
    from lunadash_manager.sessions session
    join lunadash_manager.accounts account on account.login = session.login
    join public.store_access_codes access on access.id = account.access_id
    where session.token_hash = sha256(convert_to(p_token, 'UTF8')) and session.expires_at > now()
      and account.enabled and access.is_active and access.role = account.role
      and upper(access.dealer_code) = account.login
      and (account.role = 'admin' or p_store_id = any(account.store_ids))
  ) then
    raise exception using errcode = '42501', message = 'Sign in with your manager PIN for this store.';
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

revoke all on function public.manage_staff_equipment_session(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.manage_staff_equipment_session(text, text, jsonb) to anon, authenticated;
