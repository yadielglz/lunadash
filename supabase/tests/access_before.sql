-- After the migration, before lock-down.
\o /dev/null
set role anon;
select test.is(count(*)::text, '2', 'the old app still reads tables') from employees;
select test.denied($$select luna_sign_in('BOSS','1111')$$, 'signed-out visitor calls sign-in');
reset role; set role authenticated;

select test.browser(0);
select test.is(luna_session()::text, null, 'new browser has no session');
select test.is(luna_sign_in('nobody','1111')->>'status', 'invalid', 'unknown login');
select test.is(luna_sign_in('boss ','9999')->>'status', 'invalid', 'wrong PIN');
select test.is(luna_sign_in('boss ','1111')->>'status', 'ok', 'right PIN, any case');
select test.is(luna_session()->>'role', 'admin', 'session role');
select test.is(luna_sign_in('BOSS','1111')->'access'->>'pin_hash', null, 'PIN hash is never returned');
select test.is(luna_confirm_pin('1112')->>'status', 'invalid', 'confirm wrong PIN');
select test.is(luna_confirm_pin('1111')->>'status', 'ok', 'confirm right PIN');

-- Guessing gets shut out, and the right PIN does not help until the wait ends.
select test.browser(9);
select luna_sign_in('MGRB', '000' || n) from generate_series(1, 5) n;
select test.is(luna_sign_in('MGRB','5555')->>'status', 'locked', 'locked after five tries');
select test.is(luna_sign_in('MGRB','5555')->>'retry_minutes', '5', 'first wait');
select test.is(luna_session()::text, null, 'locked login gives no session');
select test.is(luna_sign_in('MGRC','6666')->>'status', 'ok', 'other logins are unaffected');
reset role;
update private.sign_in_failures set locked_until = now() - interval '1 second' where login = 'MGRB';
set role authenticated;
select luna_sign_in('MGRB','0000');
select test.is(luna_sign_in('MGRB','5555')->>'retry_minutes', '10', 'the wait doubles');
reset role; delete from private.sign_in_failures;
