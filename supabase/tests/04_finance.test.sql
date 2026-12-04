-- Berechtigungs- und Funktionstests für Finanzen (Phase 4)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(26);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'p4-eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e2', 'p4-kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e3', 'p4-oma@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f1', 'p4-fremd@test.local', '{}', 'authenticated', 'authenticated');

create or replace function pg_temp.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create temp table t_ids (k text primary key, v uuid) on commit drop;
grant all on t_ids to authenticated;
create temp table t_codes (role text, code text) on commit drop;
grant all on t_codes to authenticated;
create or replace function pg_temp.id(p_k text) returns uuid language sql as $$ select v from t_ids where k = p_k $$;

-- Fremde Familie mit eigener Buchung
select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
insert into t_ids values ('famB', create_family('Fremd', 'Fremd'));
insert into t_ids select 'catB', id from finance_categories where family_id = pg_temp.id('famB') and key = 'groceries';
insert into transactions (family_id, date, kind, amount, description) values (pg_temp.id('famB'), '2026-12-01', 'expense', 99, 'Fremdbuchung');

-- Eigene Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000e1');
insert into t_ids values ('fam', create_family('Familie Geld', 'Mama'));
insert into family_invitations (family_id, role, created_by) values
  (pg_temp.id('fam'), 'child', auth.uid()), (pg_temp.id('fam'), 'caregiver', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = pg_temp.id('fam');
insert into t_ids select 'groceries', id from finance_categories where family_id = pg_temp.id('fam') and key = 'groceries';

select is((select count(*)::int from finance_categories where family_id = pg_temp.id('fam')), 17, 'Neue Familie erhält Standardkategorien');
select is((select count(*)::int from finance_categories), 17, 'Eltern sehen nur eigene Kategorien');

insert into transactions (family_id, date, kind, amount, category_id, description) values
  (pg_temp.id('fam'), '2026-12-02', 'expense', 54.30, pg_temp.id('groceries'), 'Lidl');
select is((select count(*)::int from transactions), 1, 'Eltern erfassen Buchung und sehen keine fremden');

select throws_ok($$ insert into transactions (family_id, date, kind, amount, category_id, description) values (pg_temp.id('fam'), '2026-12-02', 'expense', 5, pg_temp.id('catB'), 'X') $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Fremde Kategorie wird abgelehnt');
select throws_ok($$ insert into budgets (family_id, category_id, amount) values (pg_temp.id('fam'), pg_temp.id('catB'), 100) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Budget für fremde Kategorie wird abgelehnt');
select throws_ok($$ insert into transactions (family_id, date, kind, amount, description) values (pg_temp.id('fam'), '2026-12-02', 'expense', 0, 'Null') $$,
  '23514', null, 'Betrag muss positiv sein');
select throws_ok($$ insert into transactions (family_id, date, kind, amount, description) values (pg_temp.id('famB'), '2026-12-02', 'expense', 5, 'Einschleusen') $$,
  '42501', null, 'Buchung in fremder Familie wird abgelehnt');

insert into transactions (family_id, date, kind, amount, description, source, import_hash) values
  (pg_temp.id('fam'), '2026-12-03', 'expense', 10, 'Import', 'csv', 'csv:abc');
select throws_ok($$ insert into transactions (family_id, date, kind, amount, description, source, import_hash) values (pg_temp.id('fam'), '2026-12-03', 'expense', 10, 'Import', 'csv', 'csv:abc') $$,
  '23505', null, 'Doppelter CSV-Import wird erkannt');

insert into budgets (family_id, category_id, amount) values (pg_temp.id('fam'), pg_temp.id('groceries'), 600);
select throws_ok($$ insert into budgets (family_id, category_id, amount) values (pg_temp.id('fam'), pg_temp.id('groceries'), 700) $$,
  '23505', null, 'Nur ein Budget je Kategorie');

insert into savings_goals (family_id, name, target_amount, saved_amount) values (pg_temp.id('fam'), 'Urlaub', 2000, 150);
select throws_ok($$ update savings_goals set saved_amount = -1 $$, '23514', null, 'Sparstand kann nicht negativ werden');

-- Fixkosten buchen
insert into recurring_payments (family_id, name, kind, amount, category_id, interval, next_due) values
  (pg_temp.id('fam'), 'Kita', 'expense', 180, null, 'monthly', '2026-10-15'),
  (pg_temp.id('fam'), 'Kfz-Versicherung', 'expense', 420, null, 'yearly', '2027-03-01'),
  (pg_temp.id('fam'), 'Altes Abo', 'expense', 9.99, null, 'monthly', '2026-11-01');
update recurring_payments set active = false where name = 'Altes Abo';
select is(book_recurring(pg_temp.id('fam'), '2026-12-20'), 3, 'Drei fällige Kita-Zahlungen werden gebucht');
select is((select next_due from recurring_payments where name = 'Kita'), '2027-01-15'::date, 'Nächste Fälligkeit rückt weiter');
select is(book_recurring(pg_temp.id('fam'), '2026-12-20'), 0, 'Erneutes Buchen bucht nichts doppelt');
select is((select count(*)::int from transactions where source = 'recurring'), 3, 'Pausierte und künftige Zahlungen bleiben ungebucht');
select is((select sum(amount) from transactions where source = 'recurring'), 540.00::numeric, 'Beträge stimmen');

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
select is((select count(*)::int from transactions), 1, 'Fremde Familie sieht nur ihre eigene Buchung');
select is((select count(*)::int from budgets) + (select count(*)::int from savings_goals) + (select count(*)::int from recurring_payments), 0, 'Fremde sehen keine Budgets, Sparziele, Fixkosten');
select throws_ok($$ select book_recurring(pg_temp.id('fam')) $$, 'P0001', 'Dafür fehlt dir die Berechtigung', 'Fremde können keine Fixkosten buchen');
update transactions set amount = 1 where family_id = pg_temp.id('fam');
delete from budgets where family_id = pg_temp.id('fam');

-- Kind: kein Zugriff auf Finanzen
select pg_temp.login('00000000-0000-0000-0000-0000000000e2');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
select is((select count(*)::int from transactions) + (select count(*)::int from finance_categories), 0, 'Kind sieht keine Buchungen und Kategorien');
select is((select count(*)::int from budgets) + (select count(*)::int from savings_goals) + (select count(*)::int from recurring_payments), 0, 'Kind sieht keine Budgets, Sparziele, Fixkosten');
select throws_ok($$ insert into transactions (family_id, date, kind, amount, description) values (pg_temp.id('fam'), '2026-12-02', 'expense', 5, 'Kind') $$,
  '42501', null, 'Kind kann nichts buchen');
select throws_ok($$ select book_recurring(pg_temp.id('fam')) $$, 'P0001', 'Dafür fehlt dir die Berechtigung', 'Kind kann keine Fixkosten buchen');

-- Betreuung: kein Zugriff
select pg_temp.login('00000000-0000-0000-0000-0000000000e3');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'caregiver'), 'Oma') $$, 'Betreuung tritt bei');
select is((select count(*)::int from transactions) + (select count(*)::int from budgets), 0, 'Betreuung sieht keine Finanzen');

-- Eltern: Daten durch fremde Änderungsversuche unverändert
select pg_temp.login('00000000-0000-0000-0000-0000000000e1');
select is((select count(*)::int from budgets) * 1000 + (select min(amount)::int from transactions), 1010, 'Fremde Update/Delete-Versuche bleiben wirkungslos');

select * from finish();
rollback;
