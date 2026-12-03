-- Berechtigungs- und Funktionstests für Kalender & Haushalt (Phase 2)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(27);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'betreuung@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'fremd@test.local', '{}', 'authenticated', 'authenticated');

create or replace function pg_temp.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create temp table t_ids (k text primary key, v uuid) on commit drop;
grant all on t_ids to authenticated;
create temp table t_codes (role text, code text) on commit drop;
grant all on t_codes to authenticated;

-- Familie A (Eltern) und Familie B (Fremd)
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into t_ids values ('famA', create_family('Familie A', 'Papa'));
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
insert into t_ids values ('famB', create_family('Familie B', 'Fremd'));

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select is((select state_code from families where id = (select v from t_ids where k='famA')), 'BY', 'Standard-Bundesland ist Bayern');
select is((select count(*)::int from calendar_categories), 8, 'Standardkategorien werden angelegt (inkl. Müllabfuhr)');
select ok(exists(select 1 from calendar_categories where key = 'waste'), 'Kategorie Müllabfuhr existiert');
select is((select count(*)::int from rooms), 8, 'Standardräume werden angelegt');

update families set state_code = 'BW' where id = (select v from t_ids where k='famA');
select is((select state_code from families where id = (select v from t_ids where k='famA')), 'BW', 'Admin kann Bundesland ändern');
select throws_ok($$ update families set state_code = 'XX' where id = (select v from t_ids where k='famA') $$,
  '23514', null, 'Ungültiges Bundesland wird abgelehnt');

-- Einladungen für Kind und Betreuung
insert into family_invitations (family_id, role, created_by) values
  ((select v from t_ids where k='famA'), 'child', auth.uid()),
  ((select v from t_ids where k='famA'), 'caregiver', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = (select v from t_ids where k='famA');

-- Termin, Serie, Aufgabe anlegen
insert into calendar_events (family_id, title, starts_at, ends_at, created_by)
values ((select v from t_ids where k='famA'), 'Elternabend', '2026-12-10 18:00+01', '2026-12-10 19:30+01', auth.uid());
insert into t_ids select 'ev', id from calendar_events where title = 'Elternabend';
insert into calendar_events (family_id, title, starts_at, ends_at, recurrence_rule, created_by)
values ((select v from t_ids where k='famA'), 'Schwimmen', '2026-12-07 16:00+01', '2026-12-07 17:00+01', 'FREQ=WEEKLY;BYDAY=MO', auth.uid());
select is((select count(*)::int from calendar_events), 2, 'Eltern legen Termine an');

select throws_ok($$ insert into calendar_events (family_id, title, starts_at, ends_at, recurrence_rule)
  values ((select v from t_ids where k='famA'), 'X', now(), now() + interval '1 hour', 'rm -rf') $$,
  '23514', null, 'Ungültige Wiederholungsregel wird abgelehnt');
select throws_ok($$ insert into calendar_events (family_id, title, starts_at, ends_at)
  values ((select v from t_ids where k='famA'), 'X', now(), now() - interval '1 hour') $$,
  '23514', null, 'Ende vor Beginn wird abgelehnt');

insert into tasks (family_id, title, kind, due_date, recurrence_rule, points, created_by)
values ((select v from t_ids where k='famA'), 'Blumen gießen', 'plants', '2026-12-03', 'FREQ=WEEKLY;INTERVAL=1', 2, auth.uid());
insert into t_ids select 'taskRec', id from tasks where title = 'Blumen gießen';
insert into tasks (family_id, title, due_date, created_by)
values ((select v from t_ids where k='famA'), 'Rauchmelder prüfen', '2026-12-03', auth.uid());
insert into t_ids select 'taskOnce', id from tasks where title = 'Rauchmelder prüfen';

-- Familie B legt eigene Daten an
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
insert into calendar_events (family_id, title, starts_at, ends_at)
values ((select v from t_ids where k='famB'), 'Fremdtermin', now(), now() + interval '1 hour');
insert into t_ids select 'evB', id from calendar_events where title = 'Fremdtermin';

-- Isolation
select is((select count(*)::int from calendar_events), 1, 'Fremde Familie sieht nur eigene Termine');
select is((select count(*)::int from tasks), 0, 'Fremde Familie sieht keine fremden Aufgaben');
select is((select count(*)::int from rooms where family_id = (select v from t_ids where k='famA')), 0, 'Fremde Räume unsichtbar');
select throws_ok($$ insert into tasks (family_id, title) values ((select v from t_ids where k='famA'), 'Hack') $$,
  '42501', null, 'Fremder kann keine Aufgabe in fremder Familie anlegen');
select throws_ok($$ select complete_task((select v from t_ids where k='taskOnce')) $$,
  'P0001', 'Aufgabe nicht gefunden', 'Fremder kann fremde Aufgabe nicht erledigen');
delete from calendar_events where id = (select v from t_ids where k='ev');

-- Verknüpfung über Familiengrenzen: eigene Aufgabe mit fremdem Termin
select throws_ok($$ insert into tasks (family_id, title, source_event_id)
  values ((select v from t_ids where k='famB'), 'Trick', (select v from t_ids where k='ev')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Kreuzverknüpfung mit fremdem Termin wird abgelehnt');

select pg_temp.logout();
select is((select count(*)::int from calendar_events where id = (select v from t_ids where k='ev')), 1, 'Fremder konnte Termin nicht löschen');

-- Kind: Kalender nur lesen, Aufgaben erledigen
select pg_temp.login('00000000-0000-0000-0000-0000000000a2');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
select is((select count(*)::int from calendar_events), 2, 'Kind sieht Familientermine');
select throws_ok($$ insert into calendar_events (family_id, title, starts_at, ends_at)
  values ((select v from t_ids where k='famA'), 'Party', now(), now() + interval '1 hour') $$,
  '42501', null, 'Kind kann keine Termine anlegen');
select lives_ok($$ insert into calendar_event_comments (event_id, family_id, author_member_id, body)
  values ((select v from t_ids where k='ev'), (select v from t_ids where k='famA'), current_member_id((select v from t_ids where k='famA')), 'Ich komme mit!') $$,
  'Kind kann Termine kommentieren');

select lives_ok($$ select complete_task((select v from t_ids where k='taskRec'), '2026-12-10') $$, 'Kind erledigt wiederkehrende Aufgabe');
select is((select (status::text, due_date::text) from tasks where id = (select v from t_ids where k='taskRec')),
  ('open'::text, '2026-12-10'::text), 'Wiederkehrende Aufgabe rückt auf nächsten Termin vor');
select throws_ok($$ select complete_task((select v from t_ids where k='taskRec'), '2026-12-01') $$,
  'P0001', 'Der nächste Termin muss nach dem aktuellen liegen', 'Rückwärts-Termin wird abgelehnt');

select lives_ok($$ select complete_task((select v from t_ids where k='taskOnce')) $$, 'Kind erledigt einmalige Aufgabe');
select is((select count(*)::int from task_completions), 2, 'Erledigungen werden protokolliert');

-- Betreuung: kein Haushaltszugriff
select pg_temp.login('00000000-0000-0000-0000-0000000000a3');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'caregiver'), 'Oma') $$, 'Betreuung tritt bei');
select is((select count(*)::int from tasks), 0, 'Betreuung sieht standardmäßig keine Aufgaben');

select * from finish();
rollback;
