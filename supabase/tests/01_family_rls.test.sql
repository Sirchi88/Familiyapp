-- Berechtigungs- und Isolationstests für das Kern-Datenmodell (Phase 1)
-- Ausführen: npm run test:db   (benötigt laufende lokale Supabase)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(34);

-- ---------------------------------------------------------------------------
-- Testnutzer anlegen
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'anna@test.local', '{"display_name":"Anna"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'clara@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'fremd@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000e', 'oma@test.local', '{}', 'authenticated', 'authenticated');

select is(
  (select display_name from profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Anna', 'Profil wird bei Registrierung automatisch angelegt');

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

-- ---------------------------------------------------------------------------
-- Anna legt Familie an
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
create temp table t_ids (k text primary key, v uuid) on commit drop;
grant all on t_ids to authenticated;
insert into t_ids values ('fam', create_family('Familie Muster', 'Anna', '#2f6fed'));

select is((select count(*)::int from families), 1, 'Anna sieht ihre Familie');
select is((select role::text from family_members where user_id = auth.uid()), 'admin', 'Ersteller ist Administrator');
select is((select count(*)::int from family_role_permissions where family_id = (select v from t_ids where k='fam')), 44,
  'Rollenmatrix wird vollständig angelegt (4 Rollen × 11 Module)');
select is((select active_family_id from profiles where id = auth.uid()), (select v from t_ids where k='fam'),
  'Neue Familie wird aktive Familie');

-- Kind ohne Konto anlegen
insert into family_members (family_id, display_name, role, birthday)
values ((select v from t_ids where k='fam'), 'Mia', 'child', '2019-05-04');
select is((select count(*)::int from family_members), 2, 'Admin kann Mitglied ohne Konto anlegen');

select throws_ok(
  $$ insert into family_members (family_id, user_id, display_name, role)
     values ((select v from t_ids where k='fam'), '00000000-0000-0000-0000-00000000000d', 'X', 'parent') $$,
  'P0001', 'Konten können nur über Einladungen verknüpft werden',
  'Konten können nicht direkt verknüpft werden');

-- Einladungen erzeugen
insert into family_invitations (family_id, role, created_by)
values ((select v from t_ids where k='fam'), 'parent', auth.uid());
insert into t_ids select 'inv_parent', id from family_invitations where role = 'parent';
insert into family_invitations (family_id, role, created_by, member_id)
values ((select v from t_ids where k='fam'), 'child', auth.uid(),
        (select id from family_members where display_name = 'Mia'));
insert into family_invitations (family_id, role, created_by)
values ((select v from t_ids where k='fam'), 'caregiver', auth.uid());

-- ---------------------------------------------------------------------------
-- Fremder Nutzer sieht nichts
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from families), 0, 'Fremder sieht keine Familie');
select is((select count(*)::int from family_members), 0, 'Fremder sieht keine Mitglieder');
select is((select count(*)::int from family_invitations), 0, 'Fremder sieht keine Einladungen');
select is((select count(*)::int from profiles), 1, 'Fremder sieht nur sein eigenes Profil');

update families set name = 'Gehackt';
select pg_temp.logout();
select is((select name from families where id = (select v from t_ids where k='fam')), 'Familie Muster', 'Fremder kann Familie nicht ändern');

select pg_temp.login('00000000-0000-0000-0000-00000000000d');
select throws_ok(
  $$ insert into family_invitations (family_id, role, created_by)
     values ((select v from t_ids where k='fam'), 'admin', auth.uid()) $$,
  '42501', null, 'Fremder kann keine Einladung erzeugen');

select throws_ok(
  $$ select create_family('', 'X') $$,
  'P0001', 'Bitte einen Familiennamen angeben', 'Leerer Familienname wird abgelehnt');

-- ---------------------------------------------------------------------------
-- Ben tritt als Elternteil bei
-- ---------------------------------------------------------------------------
select pg_temp.logout();
insert into t_ids select 'code_parent', null;
create temp table t_codes on commit drop as select role::text as role, code from family_invitations where family_id = (select v from t_ids where k='fam');
grant all on t_codes to authenticated;

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select is(accept_invitation((select code from t_codes where role = 'parent'), 'Ben'),
  (select v from t_ids where k='fam'), 'Ben nimmt Einladung an');
select is((select role::text from family_members where user_id = auth.uid()), 'parent', 'Ben ist Elternteil');
select throws_ok(
  $$ select accept_invitation((select code from t_codes where role = 'parent'), 'Ben') $$,
  'P0001', 'Diese Einladung wurde bereits verwendet', 'Einladung ist nur einmal gültig');

select is(module_access((select v from t_ids where k='fam'), 'finance')::text, 'write', 'Elternteil: Finanzen schreiben');
select is(module_access((select v from t_ids where k='fam'), 'settings')::text, 'read', 'Elternteil: Einstellungen nur lesen');

-- Elternteil darf Admin nicht herabstufen
select throws_ok(
  $$ update family_members set role = 'child' where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  'P0001', null, 'Elternteil kann keine Rollen ändern');
select throws_ok(
  $$ update family_members set role = 'admin' where user_id = auth.uid() $$,
  'P0001', 'Nur Administratoren dürfen Rollen ändern', 'Elternteil kann sich nicht selbst zum Admin machen');
select throws_ok(
  $$ insert into family_invitations (family_id, role, created_by) values ((select v from t_ids where k='fam'), 'admin', auth.uid()) $$,
  '42501', null, 'Elternteil kann keine Admin-Einladung erstellen');

-- Elternteil darf Familieneinstellungen nicht ändern (nur lesen)
update families set name = 'Neu' where id = (select v from t_ids where k='fam');
select is((select name from families where id = (select v from t_ids where k='fam')), 'Familie Muster', 'Elternteil kann Familieneinstellungen nicht ändern');

-- ---------------------------------------------------------------------------
-- Clara übernimmt das Kinderprofil "Mia"
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000c');
select is(accept_invitation((select code from t_codes where role = 'child'), ''),
  (select v from t_ids where k='fam'), 'Kind nimmt verknüpfte Einladung an');
select is((select display_name from family_members where user_id = auth.uid()), 'Mia',
  'Bestehendes Kinderprofil wird mit dem Konto verknüpft');
select is(module_access((select v from t_ids where k='fam'), 'finance')::text, 'none', 'Kind hat keinen Finanzzugriff');
select is(module_access((select v from t_ids where k='fam'), 'documents')::text, 'none', 'Kind hat keinen Dokumentenzugriff');

select throws_ok(
  $$ insert into family_members (family_id, display_name, role) values ((select v from t_ids where k='fam'), 'Hack', 'parent') $$,
  '42501', null, 'Kind darf keine Mitglieder anlegen');

-- ---------------------------------------------------------------------------
-- Betreuungsperson (Oma) mit individueller Freigabe
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000e');
select lives_ok(
  $$ select accept_invitation((select code from t_codes where role = 'caregiver'), 'Oma') $$,
  'Betreuungsperson tritt bei');
select is(module_access((select v from t_ids where k='fam'), 'meals')::text, 'none', 'Betreuung: Essen standardmäßig gesperrt');

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
insert into member_permission_overrides (member_id, family_id, module, access)
select id, family_id, 'meals', 'read' from family_members where user_id = '00000000-0000-0000-0000-00000000000e';

select pg_temp.login('00000000-0000-0000-0000-00000000000e');
select is(module_access((select v from t_ids where k='fam'), 'meals')::text, 'read', 'Individuelle Freigabe greift');
select is((select count(*)::int from member_permission_overrides), 1, 'Betreuung sieht eigene Freigaben');

-- ---------------------------------------------------------------------------
-- Dashboard-Layouts sind privat
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
insert into dashboard_layouts (family_id, user_id, tiles)
values ((select v from t_ids where k='fam'), auth.uid(), '[{"id":"weather","visible":true}]');
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from dashboard_layouts), 0, 'Fremde Dashboard-Layouts sind unsichtbar');

-- ---------------------------------------------------------------------------
-- Letzter Administrator ist geschützt
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select throws_ok(
  $$ select leave_family((select v from t_ids where k='fam')) $$,
  'P0001', 'Die Familie benötigt mindestens einen Administrator', 'Letzter Admin kann Familie nicht verlassen');

select * from finish();
rollback;
