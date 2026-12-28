-- Test logins. PINs: admin 1111, district 2222, manager 3333, employee 4444, other store 5555.
insert into store_access_codes (id, dealer_code, store_id, pin_hash, role, label)
select ('00000000-0000-0000-0000-00000000000' || n)::uuid, login, store, encode(sha256(pin::bytea), 'hex'), role, login
from (values (1,'BOSS','MAIN','1111','admin'), (2,'DIST','AAA1','2222','district_manager'), (3,'MGRA','AAA1','3333','manager'),
  (4,'AAA1','AAA1','4444','employee'), (5,'MGRB','BBB2','5555','manager'), (6,'MGRC','AAA1','6666','manager')) v(n, login, store, pin, role);
insert into store_access_assignments (access_id, store_id) values ('00000000-0000-0000-0000-000000000006','AAA1'), ('00000000-0000-0000-0000-000000000006','BBB2');
insert into auth.users select ('10000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(0, 9) n;
insert into app_settings (store_id) values ('AAA1'), ('BBB2');
insert into employees (id, store_id, name) values ('ea','AAA1','A'), ('eb','BBB2','B');
insert into announcements (id, store_id, text) values ('na','AAA1','a'), ('nb','BBB2','b'), ('nall','ALL','all');
insert into commission_snapshots (id, store_id, snapshot_date) values ('ca','AAA1','2026-12-27'), ('cb','BBB2','2026-12-27');
insert into goals (id, store_id, title, category, target) values ('ga','AAA1','a','x',1), ('gb','BBB2','b','x',1), ('gm','main','m','x',1);
insert into nr_tracking_entries (id, sale_id, sale_date, store_id, source, category, plan_id, plan_name, line_count, mrc, nr, account_line_count_after, account_mrc_after, dashboard_pushed_at)
values ('sa','sa','2026-12-27','AAA1','manual','consumer','experience-more','Experience More',1,1,1,1,1,null), ('sb','sb','2026-12-27','BBB2','manual','consumer','experience-more','Experience More',1,1,1,1,1,null), ('sp','sp','2026-12-27','BBB2','manual','consumer','experience-more','Experience More',1,1,1,1,1,now());

-- Helpers: act as browser N, and assert.
create schema test; grant usage on schema test to public;
create function test.browser(n int) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-00000000000' || n, false) $$;
create function test.is(got text, want text, what text) returns void language plpgsql as
  $$ begin if got is distinct from want then raise exception 'FAILED %: got %, want %', what, got, want; end if; end $$;
create function test.denied(cmd text, what text) returns void language plpgsql as $$
declare n int;
begin
  begin execute cmd; get diagnostics n = row_count;
  exception when insufficient_privilege then return; end;
  if n > 0 then raise exception 'FAILED %: was allowed', what; end if;
end $$;
