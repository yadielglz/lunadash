-- Closes direct table access. Run once, by hand, AFTER:
--   1. migration 20261227180000_device_sessions.sql is applied,
--   2. the matching app version is live, and
--   3. an admin has signed in on it (this script checks that and stops if not).
-- Old browser tabs must be refreshed afterwards.

begin;

do $$
begin
  if not exists (
    select 1 from private.device_sessions session
    join public.store_access_codes code on code.id = session.access_id
    where code.role = 'admin' and code.is_active
  ) then
    raise exception 'Stopped: no admin has signed in on the new app version yet.';
  end if;
end $$;

-- Make the saved PINs slow to guess. PINs themselves do not change.
update public.store_access_codes
  set pin_hash = extensions.crypt(pin_hash, extensions.gen_salt('bf', 10))
  where pin_hash ~ '^[0-9a-f]{64}$';

-- Start clean: drop every existing policy and all access for signed-out visitors.
do $$
declare p record; t record;
begin
  for p in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- One table = who can read it, and who can write it. Writes always stay inside
-- the stores a login is assigned to, except for admins and district managers.
do $$
declare
  r record;
  in_store constant text := '((select private.session_sees_all()) or store_id = any ((select private.session_stores())::text[]))';
  signed_in constant text := '((select private.session_role()) is not null)';
  staff constant text := '((select private.session_role()) in (''admin'', ''district_manager'', ''manager'', ''employee''))';
  managers constant text := '((select private.session_role()) in (''admin'', ''district_manager'', ''manager''))';
  district constant text := '(select private.session_sees_all())';
  writes text;
begin
  for r in select * from (values
    ('employees',                     in_store,                       managers),
    ('shifts',                        in_store,                       managers),
    ('schedule_exceptions',           in_store,                       managers),
    ('schedule_blocks',               in_store,                       managers),
    ('schedule_templates',            in_store || ' and ' || staff,   managers),
    ('employee_schedule_preferences', in_store || ' and ' || managers, managers),
    ('employee_sales',                in_store || ' and ' || staff,   managers),
    ('staff_equipment',               in_store || ' and ' || managers, managers),
    ('tasks',                         in_store,                       staff),
    ('commission_snapshots',          in_store || ' and ' || staff,   district),
    ('announcements',                 signed_in || ' and (store_id = ''ALL'' or ' || in_store || ')', managers),
    ('goals',                         signed_in,                      managers),
    ('app_settings',                  signed_in,                      managers),
    -- Sales published to the dashboard count toward every store's ranking.
    ('nr_tracking_entries',           signed_in || ' and (dashboard_pushed_at is not null or (' || staff || ' and ' || in_store || '))', staff)
  ) as rules(name, reads, writers) loop
    continue when to_regclass('public.' || r.name) is null;
    writes := r.writers || ' and ' || in_store;
    execute format('grant select, insert, update, delete on public.%I to authenticated', r.name);
    execute format('create policy "read" on public.%I for select to authenticated using (%s)', r.name, r.reads);
    execute format('create policy "add" on public.%I for insert to authenticated with check (%s)', r.name, writes);
    execute format('create policy "change" on public.%I for update to authenticated using (%s) with check (%s)', r.name, writes, writes);
    execute format('create policy "remove" on public.%I for delete to authenticated using (%s)', r.name, writes);
  end loop;
end $$;

-- Logins, PINs and assignments have no policies: only the luna_* functions reach them.

grant select on public.eod_snapshot_runs to authenticated;
create policy "read" on public.eod_snapshot_runs for select to authenticated
  using ((select private.session_role()) is not null);

-- Admins manage displays, but the token that identifies a display stays private.
grant select (id, pairing_code, status, store_id, display_name, device_label, user_agent, created_at,
  approved_at, last_seen_at, command, command_issued_at, command_ack_at) on public.kiosk_enrollments to authenticated;
grant update (status, store_id, display_name, approved_at, command, command_issued_at, command_ack_at)
  on public.kiosk_enrollments to authenticated;
grant delete on public.kiosk_enrollments to authenticated;
create policy "manage" on public.kiosk_enrollments for all to authenticated
  using ((select private.session_sees_all())) with check ((select private.session_sees_all()));

commit;
