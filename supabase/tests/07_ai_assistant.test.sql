-- Berechtigungs- und Funktionstests für den KI-Assistenten (Phase 7)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(18);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000e5', 'p7-eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e6', 'p7-kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e7', 'p7-oma@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f5', 'p7-fremd@test.local', '{}', 'authenticated', 'authenticated');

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

select is(default_access('child', 'ai'), 'read'::access_level, 'Kinder dürfen den Assistenten standardmäßig nutzen');
select is(default_access('caregiver', 'ai'), 'read'::access_level, 'Betreuung darf den Assistenten standardmäßig nutzen');

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000f5');
insert into t_ids values ('famB', create_family('Fremd', 'Fremd'));
insert into t_ids select 'memberB', id from family_members where family_id = pg_temp.id('famB');
insert into ai_conversations (family_id, member_id, title) values (pg_temp.id('famB'), pg_temp.id('memberB'), 'Fremdes Gespräch');
insert into t_ids select 'convB', id from ai_conversations where title = 'Fremdes Gespräch';

-- Eigene Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000e5');
insert into t_ids values ('fam', create_family('Familie KI', 'Papa'));
insert into t_ids select 'papa', id from family_members where family_id = pg_temp.id('fam');
insert into family_invitations (family_id, role, created_by) values
  (pg_temp.id('fam'), 'child', auth.uid()), (pg_temp.id('fam'), 'caregiver', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = pg_temp.id('fam');
select is((select ai_daily_limit from families where id = pg_temp.id('fam')), 60, 'Standard-Tageslimit 60 Fragen');

insert into ai_conversations (family_id, member_id, title) values (pg_temp.id('fam'), pg_temp.id('papa'), 'Papas Frage');
insert into t_ids select 'convPapa', id from ai_conversations where title = 'Papas Frage';
insert into ai_messages (conversation_id, family_id, role, content) values
  (pg_temp.id('convPapa'), pg_temp.id('fam'), 'user', 'Was steht morgen an?'),
  (pg_temp.id('convPapa'), pg_temp.id('fam'), 'assistant', 'Morgen um 10 Uhr: Zahnarzt.');
select is(ai_requests_today(pg_temp.id('fam')), 1, 'Nur Fragen zählen zum Tageslimit');
select is((select count(*)::int from ai_conversations), 1, 'Eltern sehen nur eigene Gespräche');

select throws_ok($$ insert into ai_conversations (family_id, member_id, title) values (pg_temp.id('fam'), pg_temp.id('memberB'), 'X') $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Gespräch mit fremder Person nicht möglich');
select throws_ok($$ insert into ai_messages (conversation_id, family_id, role, content) values (pg_temp.id('convB'), pg_temp.id('fam'), 'user', 'Hallo') $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Nachricht in fremdes Gespräch nicht möglich');
select throws_ok($$ insert into ai_actions (family_id, conversation_id, member_id, kind, payload, summary) values (pg_temp.id('fam'), pg_temp.id('convPapa'), pg_temp.id('papa'), 'delete_all', '{}', 'X') $$,
  '23514', null, 'Nur bekannte Vorschlagsarten');
insert into ai_actions (family_id, conversation_id, member_id, kind, payload, summary)
  values (pg_temp.id('fam'), pg_temp.id('convPapa'), pg_temp.id('papa'), 'shopping', '{"items":[{"name":"Milch","quantity":null,"unit":null}]}', 'Milch');

-- Kind: eigenes Gespräch, Papas Gespräch bleibt privat
select pg_temp.login('00000000-0000-0000-0000-0000000000e6');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
insert into t_ids select 'mia', id from family_members where family_id = pg_temp.id('fam') and display_name = 'Mia';
select lives_ok($$ insert into ai_conversations (family_id, member_id, title) values (pg_temp.id('fam'), pg_temp.id('mia'), 'Mias Frage') $$, 'Kind kann den Assistenten nutzen');
select is((select count(*)::int from ai_conversations), 1, 'Kind sieht nur das eigene Gespräch');
select is((select count(*)::int from ai_messages) + (select count(*)::int from ai_actions), 0, 'Kind sieht Papas Nachrichten und Vorschläge nicht');
select throws_ok($$ insert into ai_conversations (family_id, member_id, title) values (pg_temp.id('fam'), pg_temp.id('papa'), 'Als Papa') $$,
  '42501', null, 'Kind kann kein Gespräch im Namen anderer anlegen');
update ai_actions set status = 'confirmed' where family_id = pg_temp.id('fam');

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000f5');
select is((select count(*)::int from ai_conversations), 1, 'Fremde sehen nur ihr eigenes Gespräch');
select is(ai_requests_today(pg_temp.id('fam')), 0, 'Fremde können das Limit der Familie nicht auslesen');

-- Eltern: Rechte entzogen → kein Zugriff mehr
select pg_temp.login('00000000-0000-0000-0000-0000000000e5');
select is((select status from ai_actions limit 1), 'pending', 'Andere konnten Papas Vorschlag nicht bestätigen');
update family_role_permissions set access = 'none' where family_id = pg_temp.id('fam') and role = 'child' and module = 'ai';

select pg_temp.login('00000000-0000-0000-0000-0000000000e6');
select is((select count(*)::int from ai_conversations), 0, 'Ohne Modulrecht sieht das Kind keine Gespräche mehr');
select throws_ok($$ insert into ai_conversations (family_id, member_id, title) values (pg_temp.id('fam'), pg_temp.id('mia'), 'Nochmal') $$,
  '42501', null, 'Ohne Modulrecht keine neuen Gespräche');

select * from finish();
rollback;
