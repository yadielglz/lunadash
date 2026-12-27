-- Server-checked sign-in.
--
-- Each browser gets a Supabase anonymous user. Signing in with a store login
-- and PIN links that user to an access row, and the database reads the role and
-- stores from there. This file only adds things, so the previous app version
-- keeps working. supabase/rollout/lock_down_access.sql closes the tables.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon;

create table private.device_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_id uuid references public.store_access_codes(id) on delete cascade,
  kiosk_id text references public.kiosk_enrollments(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  check (num_nonnulls(access_id, kiosk_id) = 1)
);
create index device_sessions_access_idx on private.device_sessions (access_id);
create index device_sessions_kiosk_idx on private.device_sessions (kiosk_id);

create table private.sign_in_failures (
  login text primary key,
  failures integer not null default 0,
  last_failure timestamptz not null default now(),
  locked_until timestamptz
);

revoke all on all tables in schema private from public, anon, authenticated;

-- ── Who is asking ────────────────────────────────────────────────────────────

create function private.session_access_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select code.id
  from private.device_sessions session
  join public.store_access_codes code on code.id = session.access_id and code.is_active
  where session.user_id = (select auth.uid()) and session.expires_at > now()
$$;

create function private.session_role()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select role from public.store_access_codes where id = private.session_access_id()),
    (select 'display' from private.device_sessions session
     join public.kiosk_enrollments kiosk on kiosk.id = session.kiosk_id and kiosk.status = 'approved'
     where session.user_id = (select auth.uid()))
  )
$$;

create function private.access_stores(p_access_id uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select array_agg(store_id order by store_id) from public.store_access_assignments
     where access_id = p_access_id::text),
    (select array[store_id] from public.store_access_codes where id = p_access_id),
    '{}'
  )
$$;

create function private.session_stores()
returns text[] language sql stable security definer set search_path = '' as $$
  select case when private.session_access_id() is not null
    then private.access_stores(private.session_access_id())
    else coalesce((
      select array[kiosk.store_id] from private.device_sessions session
      join public.kiosk_enrollments kiosk on kiosk.id = session.kiosk_id and kiosk.status = 'approved'
      where session.user_id = (select auth.uid()) and kiosk.store_id is not null
    ), '{}') end
$$;

-- Admins and district managers work across every store, as they do in the app.
create function private.session_sees_all()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.session_role() in ('admin', 'district_manager'), false)
$$;

create function private.access_json(p_access_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(code) - 'pin_hash'
    || jsonb_build_object('assigned_store_ids', to_jsonb(private.access_stores(code.id)))
  from public.store_access_codes code where code.id = p_access_id
$$;

-- PINs were saved as plain SHA-256. New ones are bcrypt over the same digest,
-- so both formats verify and nobody has to choose a new PIN.
create function private.pin_digest(p_pin text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_pin, 'UTF8')), 'hex')
$$;

create function private.pin_matches(p_pin text, p_hash text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(case when p_hash like '$2%'
    then extensions.crypt(private.pin_digest(p_pin), p_hash) = p_hash
    else private.pin_digest(p_pin) = p_hash end, false)
$$;

-- ── Sign in and out ──────────────────────────────────────────────────────────

create function private.lock_minutes(p_login text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz;
begin
  insert into private.sign_in_failures (login) values (p_login) on conflict (login) do nothing;
  select locked_until into v_until from private.sign_in_failures where login = p_login for update;
  return coalesce(greatest(0, ceil(extract(epoch from v_until - now()) / 60)), 0)::int;
end;
$$;

-- Five tries, then a wait that doubles from 5 minutes up to an hour.
create function private.record_failure(p_login text)
returns void language sql security definer set search_path = '' as $$
  update private.sign_in_failures set
    failures = case when last_failure < now() - interval '1 day' then 1 else failures + 1 end,
    locked_until = case when last_failure >= now() - interval '1 day' and failures >= 4
      then now() + make_interval(mins => least(60, 5 * power(2, least(failures - 4, 4))::int)) end,
    last_failure = now()
  where login = p_login
$$;

create function public.luna_sign_in(p_login text, p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_login text := upper(trim(p_login));
  v_code public.store_access_codes%rowtype;
  v_match uuid;
  v_wait integer;
begin
  if auth.uid() is null then raise exception 'Sign-in is not available.' using errcode = '42501'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$'
     or not exists (select 1 from public.store_access_codes where upper(dealer_code) = v_login and is_active) then
    return jsonb_build_object('status', 'invalid');
  end if;

  v_wait := private.lock_minutes(v_login);
  if v_wait > 0 then return jsonb_build_object('status', 'locked', 'retry_minutes', v_wait); end if;

  -- Login names are not guaranteed unique, so the PIN picks the login.
  for v_code in select * from public.store_access_codes
    where upper(dealer_code) = v_login and is_active order by created_at loop
    if private.pin_matches(p_pin, v_code.pin_hash) then v_match := v_code.id; exit; end if;
  end loop;

  if v_match is null then
    perform private.record_failure(v_login);
    return jsonb_build_object('status', 'invalid');
  end if;

  delete from private.sign_in_failures where login = v_login;
  insert into private.device_sessions (user_id, access_id) values (auth.uid(), v_match)
  on conflict (user_id) do update set access_id = excluded.access_id, kiosk_id = null,
    created_at = now(), expires_at = excluded.expires_at;
  update public.store_access_codes set last_used_at = now() where id = v_match;
  return jsonb_build_object('status', 'ok', 'access', private.access_json(v_match));
end;
$$;

create function public.luna_sign_out()
returns void language sql security definer set search_path = '' as $$
  delete from private.device_sessions where user_id = (select auth.uid())
$$;

-- Asks for the PIN again before opening a protected page.
create function public.luna_confirm_pin(p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_code public.store_access_codes%rowtype;
  v_wait integer;
begin
  select * into v_code from public.store_access_codes where id = private.session_access_id();
  if not found then return jsonb_build_object('status', 'signed_out'); end if;
  v_wait := private.lock_minutes(upper(v_code.dealer_code));
  if v_wait > 0 then return jsonb_build_object('status', 'locked', 'retry_minutes', v_wait); end if;
  if not private.pin_matches(p_pin, v_code.pin_hash) then
    perform private.record_failure(upper(v_code.dealer_code));
    return jsonb_build_object('status', 'invalid');
  end if;
  delete from private.sign_in_failures where login = upper(v_code.dealer_code);
  return jsonb_build_object('status', 'ok');
end;
$$;

-- What the server lets this browser do; null when signed out. Regular use keeps
-- the session going, 30 idle days end it.
create function public.luna_session()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update private.device_sessions set expires_at = now() + interval '30 days'
    where user_id = auth.uid() and expires_at between now() and now() + interval '29 days';
  if private.session_role() is null then return null; end if;
  return jsonb_build_object(
    'access_id', private.session_access_id(),
    'role', private.session_role(),
    'all_stores', private.session_sees_all(),
    'store_ids', to_jsonb(private.session_stores()));
end;
$$;

create function public.luna_complete_onboarding()
returns void language sql security definer set search_path = '' as $$
  update public.store_access_codes set onboarded_at = now() where id = private.session_access_id()
$$;

-- ── Managing logins ──────────────────────────────────────────────────────────

create function private.can_manage_access(p_access_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case private.session_role()
      when 'admin' then true
      when 'district_manager' then code.role not in ('admin', 'district_manager') or code.id = private.session_access_id()
      when 'manager' then code.role not in ('admin', 'district_manager')
        and private.access_stores(code.id) <@ private.session_stores()
      else false end
    from public.store_access_codes code where code.id = p_access_id), false)
$$;

create function public.luna_access_list()
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select private.access_json(code.id) from public.store_access_codes code
  where private.can_manage_access(code.id) order by code.created_at desc
$$;

create function public.luna_access_save(p_id uuid, p_patch jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.session_role();
  v_old public.store_access_codes%rowtype;
  v_new public.store_access_codes%rowtype;
  v_other public.store_access_codes%rowtype;
  v_pin text := p_patch ->> 'pin';
begin
  if v_role is null or v_role not in ('admin', 'district_manager', 'manager') then
    raise exception 'Sign in as a manager to change logins.' using errcode = '42501';
  end if;
  if p_id is null then
    if v_role = 'manager' then raise exception 'Only admins and district managers can add logins.' using errcode = '42501'; end if;
    if v_pin is null then raise exception 'PIN must be 4 digits.'; end if;
    v_new.is_active := true;
  else
    select * into v_old from public.store_access_codes where id = p_id for update;
    if not found or not private.can_manage_access(p_id) then
      raise exception 'You cannot change this login.' using errcode = '42501';
    end if;
    v_new := v_old;
  end if;

  v_new.label := coalesce(p_patch ->> 'label', v_new.label);
  v_new.is_active := coalesce((p_patch ->> 'is_active')::boolean, v_new.is_active);
  if v_role <> 'manager' then
    v_new.role := coalesce(p_patch ->> 'role', v_new.role);
    v_new.store_id := coalesce(p_patch ->> 'store_id', v_new.store_id);
    if p_id is null or v_role = 'admin' then
      v_new.dealer_code := coalesce(p_patch ->> 'dealer_code', v_new.dealer_code);
    end if;
  end if;
  if v_role <> 'admin' and v_new.role in ('admin', 'district_manager') and v_new.role is distinct from v_old.role then
    raise exception 'Only an admin can grant that role.' using errcode = '42501';
  end if;
  if coalesce(v_new.dealer_code, '') !~* '^[A-Z0-9_-]{2,20}$' or coalesce(v_new.store_id, '') = '' then
    raise exception 'Login and store are required.';
  end if;
  if v_old.role = 'admin' and v_old.is_active and (v_new.role <> 'admin' or not v_new.is_active)
     and not exists (select 1 from public.store_access_codes where role = 'admin' and is_active and id <> p_id) then
    raise exception 'Keep at least one active admin login.';
  end if;

  if v_pin is not null then
    if v_pin !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits.'; end if;
    v_new.pin_hash := extensions.crypt(private.pin_digest(v_pin), extensions.gen_salt('bf', 10));
    for v_other in select * from public.store_access_codes
      where upper(dealer_code) = upper(v_new.dealer_code) and id is distinct from p_id loop
      if private.pin_matches(v_pin, v_other.pin_hash) then
        raise exception 'Choose a different PIN for this login.';
      end if;
    end loop;
  end if;

  if p_id is null then
    insert into public.store_access_codes (dealer_code, store_id, pin_hash, role, label, is_active)
    values (v_new.dealer_code, v_new.store_id, v_new.pin_hash, v_new.role, v_new.label, true)
    returning id into p_id;
  else
    update public.store_access_codes set dealer_code = v_new.dealer_code, store_id = v_new.store_id,
      pin_hash = v_new.pin_hash, role = v_new.role, label = v_new.label, is_active = v_new.is_active,
      onboarded_at = case when (p_patch ->> 'reset_onboarding')::boolean then null else onboarded_at end
    where id = p_id;
    if v_pin is not null then
      delete from private.device_sessions where access_id = p_id and user_id <> auth.uid();
      delete from private.sign_in_failures where login = upper(v_new.dealer_code);
    end if;
  end if;

  if v_role <> 'manager' and jsonb_typeof(p_patch -> 'assigned_store_ids') = 'array' then
    delete from public.store_access_assignments where access_id = p_id::text;
    insert into public.store_access_assignments (access_id, store_id)
      select distinct p_id::text, value from jsonb_array_elements_text(p_patch -> 'assigned_store_ids');
  end if;
  return p_id;
end;
$$;

create function public.luna_access_delete(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_manage_access(p_id) or p_id = private.session_access_id() then
    raise exception 'You cannot delete this login.' using errcode = '42501';
  end if;
  delete from public.store_access_assignments where access_id = p_id::text;
  delete from public.store_access_codes where id = p_id;
end;
$$;

-- ── Store displays ───────────────────────────────────────────────────────────

create function public.luna_kiosk_start(p_label text, p_user_agent text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_kiosk public.kiosk_enrollments%rowtype;
  v_raw text := upper(encode(extensions.gen_random_bytes(3), 'hex'));
begin
  if auth.uid() is null then raise exception 'Sign-in is not available.' using errcode = '42501'; end if;
  delete from public.kiosk_enrollments where status = 'pending' and created_at < now() - interval '1 day';
  if (select count(*) from public.kiosk_enrollments where status = 'pending') >= 25 then
    raise exception 'Too many displays are waiting for approval. Try again later.';
  end if;
  insert into public.kiosk_enrollments (id, pairing_code, device_token, status, device_label, user_agent)
  values (gen_random_uuid()::text, left(v_raw, 3) || '-' || right(v_raw, 3),
    encode(extensions.gen_random_bytes(32), 'hex'), 'pending', left(p_label, 80), left(p_user_agent, 300))
  returning * into v_kiosk;
  return to_jsonb(v_kiosk);
end;
$$;

-- The token proves which display this is. Also records the heartbeat.
create function public.luna_kiosk_check(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_kiosk public.kiosk_enrollments%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign-in is not available.' using errcode = '42501'; end if;
  update public.kiosk_enrollments set last_seen_at = now() where device_token = p_token returning * into v_kiosk;
  if not found then return null; end if;
  if v_kiosk.status = 'approved' then
    insert into private.device_sessions (user_id, kiosk_id) values (auth.uid(), v_kiosk.id)
    on conflict (user_id) do update set kiosk_id = excluded.kiosk_id, access_id = null
      where private.device_sessions.kiosk_id is distinct from excluded.kiosk_id;
  end if;
  return to_jsonb(v_kiosk);
end;
$$;

create function public.luna_kiosk_ack(p_token text)
returns void language sql security definer set search_path = '' as $$
  update public.kiosk_enrollments set command_ack_at = command_issued_at where device_token = p_token
$$;

-- ── Permissions ──────────────────────────────────────────────────────────────

revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.session_role(), private.session_stores(), private.session_sees_all() to authenticated;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc
    where pronamespace = 'public'::regnamespace and proname like 'luna\_%' loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
