-- After lock-down.
\o /dev/null
select test.is(count(*)::text, '0', 'no plain SHA-256 PINs left') from store_access_codes where pin_hash not like '$2%';

set role anon;
do $$ declare t text; begin
  foreach t in array array['employees','goals','store_access_codes','store_access_assignments','kiosk_enrollments','app_settings','eod_snapshot_runs','nr_tracking_entries'] loop
    perform test.denied('select * from ' || t, 'signed-out read of ' || t);
  end loop; end $$;
reset role; set role authenticated;

select test.browser(8);
select test.is((select count(*) from employees)::text || (select count(*) from goals)::text || (select count(*) from app_settings)::text
  || (select count(*) from nr_tracking_entries)::text || (select count(*) from announcements)::text, '00000', 'browser without a PIN sees nothing');
select test.is(count(*)::text, '0', 'browser without a PIN lists no logins') from luna_access_list();
select test.denied($$select luna_access_save(null, '{"pin":"1234","role":"admin","dealer_code":"HACK","store_id":"AAA1"}')$$, 'browser without a PIN adds a login');

-- Admin
select test.browser(0);
select test.is(count(*)::text, '2', 'admin sees every store') from employees;
select test.is(count(*)::text, '6', 'admin lists every login') from luna_access_list();
select test.is(count(*)::text, '0', 'no PIN hash in the list') from luna_access_list() r where r ? 'pin_hash';
select test.denied('select * from store_access_codes', 'PINs unreadable even for admins');
select test.denied('select * from private.device_sessions', 'sessions unreadable');
select test.denied($$select private.access_json('00000000-0000-0000-0000-000000000001')$$, 'internal functions are private');
insert into goals (id, store_id, title, category, target) values ('gm2','main','m','x',1);

-- Employee
select test.browser(1);
select test.is(luna_sign_in('AAA1','4444')->>'status', 'ok', 'converted PIN still works');
select test.is(string_agg(store_id, ','), 'AAA1', 'employee sees own store') from employees;
select test.is(string_agg(id, ',' order by id), 'na,nall', 'employee announcements') from announcements;
select test.is(string_agg(id, ',' order by id), 'sa,sp', 'own sales plus published ones') from nr_tracking_entries;
select test.denied($$update employees set name = 'x'$$, 'employee edits the team');
select test.denied($$insert into announcements (id, store_id, text) values ('z','AAA1','z')$$, 'employee posts an announcement');
select test.denied($$insert into shifts (id, store_id, date, start_time, end_time) values ('z','AAA1','d','1','2')$$, 'employee edits the schedule');
select test.is(count(*)::text, '0', 'employee lists no logins') from luna_access_list();
insert into nr_tracking_entries (id, sale_id, sale_date, store_id, source, category, plan_id, plan_name, line_count, mrc, nr, account_line_count_after, account_mrc_after)
values ('s2','s2','2026-12-27','AAA1','manual','consumer','experience-more','Experience More',1,1,1,1,1);
select test.denied($$update nr_tracking_entries set store_id = 'BBB2' where id = 's2'$$, 'moving a sale to another store');

-- Manager
select test.browser(2);
select test.is(luna_sign_in('MGRA','3333')->>'status', 'ok', 'manager signs in');
update employees set name = 'New' where store_id = 'AAA1';
select test.is(name, 'New', 'manager edits own team') from employees where id = 'ea';
select test.denied($$update employees set name = 'x' where store_id = 'BBB2'$$, 'manager edits another store');
select test.denied($$insert into employees (id, store_id, name) values ('z','BBB2','z')$$, 'manager adds to another store');
select test.denied($$insert into announcements (id, store_id, text) values ('z','ALL','z')$$, 'manager announces to all stores');
select test.denied($$update commission_snapshots set notes = 'x'$$, 'manager edits commissions');
select test.is(string_agg(r->>'dealer_code', ',' order by r->>'dealer_code'), 'AAA1,MGRA', 'manager lists own store logins') from luna_access_list() r;
select test.denied($$select luna_access_save('00000000-0000-0000-0000-000000000005', '{"pin":"1234"}')$$, 'manager resets another store PIN');
select test.denied($$select luna_access_save('00000000-0000-0000-0000-000000000001', '{"pin":"1234"}')$$, 'manager resets the admin PIN');
select luna_access_save('00000000-0000-0000-0000-000000000003', '{"role":"admin"}');
select test.is(luna_session()->>'role', 'manager', 'manager cannot promote themselves');
select luna_access_save('00000000-0000-0000-0000-000000000004', '{"pin":"4545"}');
select test.browser(1);
select test.is(luna_session()::text, null, 'a new PIN signs other devices out');
select test.is(luna_sign_in('AAA1','4444')->>'status', 'invalid', 'old PIN stops working');
select test.is(luna_sign_in('AAA1','4545')->>'status', 'ok', 'new PIN works');

-- Manager with two stores
select test.browser(3);
select luna_sign_in('MGRC','6666');
select test.is(count(*)::text, '2', 'both assigned stores') from employees;

-- District manager
select test.browser(4);
select luna_sign_in('DIST','2222');
select test.denied($$select luna_access_save(null, '{"pin":"1234","role":"admin","dealer_code":"NEWA","store_id":"AAA1"}')$$, 'district manager creates an admin');
select test.denied($$select luna_access_save('00000000-0000-0000-0000-000000000003', '{"role":"admin"}')$$, 'district manager grants admin');
select test.denied($$select luna_access_delete('00000000-0000-0000-0000-000000000001')$$, 'district manager deletes the admin');
select luna_access_save(null, '{"pin":"7777","role":"employee","dealer_code":"NEWE","store_id":"BBB2","label":"New","assigned_store_ids":["BBB2"]}');
select test.browser(5);
select test.is(luna_sign_in('newe','7777')->'access'->>'assigned_store_ids', '["BBB2"]', 'new login works');
select luna_complete_onboarding();
select test.is((luna_sign_in('newe','7777')->'access'->>'onboarded_at' is not null)::text, 'true', 'onboarding saved');

-- Turning a login off takes effect at once.
select test.browser(0);
select luna_access_save((select (r->>'id')::uuid from luna_access_list() r where r->>'dealer_code' = 'NEWE'), '{"is_active":false}');
do $$ begin perform luna_access_save('00000000-0000-0000-0000-000000000001', '{"is_active":false}');
  raise exception 'FAILED last admin was turned off';
exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; end $$;
select test.browser(5);
select test.is(count(*)::text, '0', 'disabled login sees nothing') from employees;

-- Display pairing
select test.browser(6);
create temp table kiosk as select luna_kiosk_start('Test', 'ua') as k;
select test.is(luna_kiosk_check(k->>'device_token')->>'status', 'pending', 'waits for approval') from kiosk;
select test.is(count(*)::text, '0', 'pending display sees nothing') from employees;
select test.denied($$update kiosk_enrollments set status = 'approved'$$, 'a display approves itself');
select test.browser(2);
select test.denied($$update kiosk_enrollments set status = 'approved'$$, 'a manager approves a display');
select test.browser(0);
select test.denied('select device_token from kiosk_enrollments', 'admin reads display tokens');
select test.is(status, 'pending', 'admin sees the request') from kiosk_enrollments;
update kiosk_enrollments set status = 'approved', store_id = 'BBB2';
select test.browser(6);
select test.is(luna_kiosk_check(k->>'device_token')->>'status', 'approved', 'approved') from kiosk;
select test.is(string_agg(store_id, ','), 'BBB2', 'display sees its store') from employees;
select test.is(string_agg(id, ','), 'sp', 'display sees published sales only') from nr_tracking_entries;
select test.is(count(*)::text, '0', 'display sees no commissions') from commission_snapshots;
select test.denied($$update employees set name = 'x'$$, 'display edits');
select test.is(luna_kiosk_check('guess')::text, null, 'unknown token');
select test.browser(0);
delete from kiosk_enrollments;
select test.browser(6);
select test.is(luna_session()::text, null, 'removed display is signed out');

select test.browser(0);
select luna_sign_out();
select test.is(count(*)::text, '0', 'signed out') from employees;
