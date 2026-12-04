-- Berechtigungs- und Funktionstests für Dokumente, Kontakte und Datei-Ablage (Phase 6)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(26);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000c5', 'p6-eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c6', 'p6-kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c7', 'p6-oma@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d5', 'p6-fremd@test.local', '{}', 'authenticated', 'authenticated');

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

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000d5');
insert into t_ids values ('famB', create_family('Fremd', 'Fremd'));
insert into t_ids select 'memberB', id from family_members where family_id = pg_temp.id('famB');
insert into documents (family_id, title) values (pg_temp.id('famB'), 'Fremder Vertrag');
insert into contacts (family_id, name, phone) values (pg_temp.id('famB'), 'Fremder Arzt', '0800 1');

-- Eigene Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000c5');
insert into t_ids values ('fam', create_family('Familie Dokumente', 'Papa'));
insert into family_invitations (family_id, role, created_by) values
  (pg_temp.id('fam'), 'child', auth.uid()), (pg_temp.id('fam'), 'caregiver', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = pg_temp.id('fam');

insert into documents (family_id, title, kind) values (pg_temp.id('fam'), 'Mietvertrag', 'contract');
insert into documents (family_id, title, kind, share_with_caregivers, file_path, file_name)
  values (pg_temp.id('fam'), 'Impfpass Mia', 'vaccination', true, pg_temp.id('fam')::text || '/a/impfpass.pdf', 'impfpass.pdf');
insert into documents (family_id, title, kind, amount, due_date) values (pg_temp.id('fam'), 'Rechnung Kinderwagen', 'invoice', 249.99, '2026-12-20');
insert into contacts (family_id, name, kind, phone, share_with_caregivers) values (pg_temp.id('fam'), 'Dr. Huber', 'doctor', '08331 1234', true);
insert into contacts (family_id, name, kind, mobile) values (pg_temp.id('fam'), 'Vermieter', 'other', '0170 555');

select is((select count(*)::int from documents), 3, 'Eltern sehen nur eigene Dokumente');
select is((select count(*)::int from contacts), 2, 'Eltern sehen nur eigene Kontakte');
select throws_ok($$ insert into documents (family_id, title) values (pg_temp.id('fam'), '   ') $$, '23514', null, 'Titel ist Pflicht');
select throws_ok($$ insert into documents (family_id, title, kind) values (pg_temp.id('fam'), 'X', 'tagebuch') $$, '23514', null, 'Unbekannte Dokumentart wird abgelehnt');
select throws_ok($$ insert into documents (family_id, title, file_path, file_name) values (pg_temp.id('fam'), 'X', pg_temp.id('famB')::text || '/x/a.pdf', 'a.pdf') $$,
  '23514', null, 'Datei muss im Ordner der eigenen Familie liegen');
select throws_ok($$ insert into documents (family_id, title, amount) values (pg_temp.id('fam'), 'X', -5) $$, '23514', null, 'Negativer Betrag wird abgelehnt');
select throws_ok($$ insert into documents (family_id, title, member_id) values (pg_temp.id('fam'), 'X', pg_temp.id('memberB')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Fremde Person kann nicht verknüpft werden');
select throws_ok($$ insert into contacts (family_id, name, phone) values (pg_temp.id('fam'), 'X', '<script>') $$, '23514', null, 'Ungültige Telefonnummer wird abgelehnt');
select throws_ok($$ insert into contacts (family_id, name, website) values (pg_temp.id('fam'), 'X', 'javascript:alert(1)') $$, '23514', null, 'Nur http(s)-Webseiten');
select throws_ok($$ insert into contacts (family_id, name, member_id) values (pg_temp.id('fam'), 'X', pg_temp.id('memberB')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Kontakt kann nicht mit fremder Person verknüpft werden');

-- Storage: Ordner der eigenen Familie
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner) values ('documents', %L, auth.uid()) $$, pg_temp.id('fam')::text || '/a/impfpass.pdf'),
  'Eltern laden in den eigenen Ordner hoch');
select throws_ok(format($$ insert into storage.objects (bucket_id, name, owner) values ('documents', %L, auth.uid()) $$, pg_temp.id('famB')::text || '/b/x.pdf'),
  '42501', null, 'Hochladen in fremden Ordner wird abgelehnt');
insert into storage.objects (bucket_id, name, owner) values ('documents', pg_temp.id('fam')::text || '/b/vertrag.pdf', auth.uid());

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000d5');
select is((select count(*)::int from documents) + (select count(*)::int from contacts), 2, 'Fremde sehen nur ihre eigenen Einträge');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 0, 'Fremde sehen keine Dateien der Familie');
select throws_ok($$ insert into documents (family_id, title) values (pg_temp.id('fam'), 'Einschleusen') $$, '42501', null, 'Fremde können keine Dokumente anlegen');
update documents set paid = true where family_id = pg_temp.id('fam');
delete from contacts where family_id = pg_temp.id('fam');

-- Kind: keine Dokumente, Kontakte nur lesen
select pg_temp.login('00000000-0000-0000-0000-0000000000c6');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
select is((select count(*)::int from documents), 0, 'Kind sieht keine Dokumente');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 0, 'Kind sieht keine Dateien');
select is((select count(*)::int from contacts), 2, 'Kind sieht die Familienkontakte');
select throws_ok($$ insert into contacts (family_id, name, phone) values (pg_temp.id('fam'), 'Kind', '123') $$, '42501', null, 'Kind kann keine Kontakte anlegen');

-- Betreuung: nur ausdrücklich Freigegebenes
select pg_temp.login('00000000-0000-0000-0000-0000000000c7');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'caregiver'), 'Oma') $$, 'Oma tritt als Betreuung bei');
select results_eq($$ select title from documents $$, $$ values ('Impfpass Mia') $$, 'Betreuung sieht nur das freigegebene Dokument');
select results_eq($$ select name from contacts $$, $$ values ('Dr. Huber') $$, 'Betreuung sieht nur freigegebene Kontakte');
select results_eq($$ select name from storage.objects where bucket_id = 'documents' $$, $$ values (pg_temp.id('fam')::text || '/a/impfpass.pdf') $$,
  'Betreuung kann nur die freigegebene Datei laden');

-- Eltern: Fremde haben nichts verändert
select pg_temp.login('00000000-0000-0000-0000-0000000000c5');
select is((select count(*)::int from documents where paid), 0, 'Fremde konnten nichts als bezahlt markieren');
select is((select count(*)::int from contacts), 2, 'Fremde konnten keine Kontakte löschen');

select * from finish();
rollback;
