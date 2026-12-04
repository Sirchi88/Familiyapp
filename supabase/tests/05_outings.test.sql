-- Berechtigungs- und Funktionstests für Ausflüge, Orte, Packlisten (Phase 5)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a5', 'p5-eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a6', 'p5-kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a7', 'p5-oma@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b5', 'p5-fremd@test.local', '{}', 'authenticated', 'authenticated');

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
select pg_temp.login('00000000-0000-0000-0000-0000000000b5');
insert into t_ids values ('famB', create_family('Fremd', 'Fremd'));
insert into places (family_id, name) values (pg_temp.id('famB'), 'Fremder Ort');
insert into t_ids select 'placeB', id from places where name = 'Fremder Ort';
insert into t_ids select 'memberB', id from family_members where family_id = pg_temp.id('famB');
insert into t_ids select 'tplB', id from packing_templates where family_id = pg_temp.id('famB') and key = 'swimming';

-- Eigene Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000a5');
insert into t_ids values ('fam', create_family('Familie Ausflug', 'Papa'));
insert into family_invitations (family_id, role, created_by) values
  (pg_temp.id('fam'), 'child', auth.uid()), (pg_temp.id('fam'), 'caregiver', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = pg_temp.id('fam');

select is((select count(*)::int from packing_templates where family_id = pg_temp.id('fam')), 4, 'Neue Familie erhält Packlisten-Vorlagen');
select is((select count(*)::int from packing_templates where family_id = pg_temp.id('fam') and auto_apply), 2, 'Tagesausflug und Kleinkind werden automatisch übernommen');
select is((select count(*)::int from packing_templates), 4, 'Eltern sehen nur eigene Vorlagen');

insert into places (family_id, name, category, setting) values (pg_temp.id('fam'), 'Wildpark', 'animals', 'outdoor');
insert into t_ids select 'place', id from places where name = 'Wildpark';
select throws_ok($$ insert into places (family_id, name) values (pg_temp.id('fam'), ' wildpark ') $$, '23505', null, 'Ort nicht doppelt anlegbar');
select throws_ok($$ insert into places (family_id, name, category) values (pg_temp.id('fam'), 'X', 'casino') $$, '23514', null, 'Unbekannte Ortsart wird abgelehnt');
select throws_ok($$ insert into places (family_id, name, website) values (pg_temp.id('fam'), 'Y', 'javascript:alert(1)') $$, '23514', null, 'Nur http(s)-Webseiten');

select throws_ok($$ insert into outings (family_id, title, status) values (pg_temp.id('fam'), 'Ohne Datum', 'planned') $$, '23514', null, 'Geplanter Ausflug braucht ein Datum');
select throws_ok($$ insert into outings (family_id, title, status, place_id) values (pg_temp.id('fam'), 'Fremd', 'idea', pg_temp.id('placeB')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Fremder Ort kann nicht verknüpft werden');
select throws_ok($$ insert into outings (family_id, title, status, participant_ids) values (pg_temp.id('fam'), 'Fremd', 'idea', array[pg_temp.id('memberB')]) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Fremde Person kann nicht mitkommen');

insert into outings (family_id, title, status, date, place_id) values (pg_temp.id('fam'), 'Wildpark', 'planned', '2026-12-12', pg_temp.id('place'));
insert into t_ids select 'outing', id from outings where title = 'Wildpark';
insert into packing_items (family_id, outing_id, name) values (pg_temp.id('fam'), pg_temp.id('outing'), 'Sonnencreme');
select is(apply_packing_template(pg_temp.id('outing'), (select id from packing_templates where family_id = pg_temp.id('fam') and key = 'day_trip')), 9,
  'Vorlage wird übernommen, Vorhandenes nicht doppelt');
select is(apply_packing_template(pg_temp.id('outing'), (select id from packing_templates where family_id = pg_temp.id('fam') and key = 'day_trip')), 0, 'Zweites Übernehmen fügt nichts hinzu');
select throws_ok($$ select apply_packing_template(pg_temp.id('outing'), pg_temp.id('tplB')) $$, 'P0001', 'Vorlage nicht gefunden', 'Fremde Vorlage wird abgelehnt');

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000b5');
select is((select count(*)::int from places) + (select count(*)::int from outings) + (select count(*)::int from packing_items), 1, 'Fremde sehen nur ihren eigenen Ort');
select throws_ok($$ select apply_packing_template(pg_temp.id('outing'), pg_temp.id('tplB')) $$, 'P0001', 'Ausflug nicht gefunden', 'Fremde können keine Vorlage anwenden');
select throws_ok($$ insert into places (family_id, name) values (pg_temp.id('fam'), 'Einschleusen') $$, '42501', null, 'Fremde können keine Orte anlegen');
update packing_items set packed = true where outing_id = pg_temp.id('outing');

-- Kind: darf ansehen, aber nichts ändern
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
select is((select count(*)::int from outings), 1, 'Kind sieht geplante Ausflüge');
select is((select count(*)::int from packing_items), 10, 'Kind sieht die Packliste');
select throws_ok($$ insert into outings (family_id, title, status) values (pg_temp.id('fam'), 'Kind plant', 'idea') $$, '42501', null, 'Kind kann keine Ausflüge anlegen');

-- Betreuung: kein Zugriff
select pg_temp.login('00000000-0000-0000-0000-0000000000a7');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'caregiver'), 'Oma') $$, 'Betreuung tritt bei');
select is((select count(*)::int from outings) + (select count(*)::int from places) + (select count(*)::int from packing_templates), 0, 'Betreuung sieht standardmäßig keine Ausflüge');

-- Eltern: fremder Update-Versuch wirkungslos
select pg_temp.login('00000000-0000-0000-0000-0000000000a5');
select is((select count(*)::int from packing_items where packed), 0, 'Fremde können nichts abhaken');

select * from finish();
rollback;
