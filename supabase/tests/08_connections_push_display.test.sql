-- Phase 8: Kalender-Abos, geheime Links (Feed/Wanddisplay), Push-Mitteilungen
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(30);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000008a1', 'p8-eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000008a2', 'p8-kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000008f1', 'p8-fremd@test.local', '{}', 'authenticated', 'authenticated');

create or replace function pg_temp.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;

create temp table t_ids (k text primary key, v uuid) on commit drop;
grant all on t_ids to authenticated, anon;
create temp table t_codes (role text, code text) on commit drop;
grant all on t_codes to authenticated;
create or replace function pg_temp.id(p_k text) returns uuid language sql as $$ select v from t_ids where k = p_k $$;

-- Token (im echten Betrieb zufällig, hier fest)
create or replace function pg_temp.tok(p text) returns text language sql as $$ select repeat(p, 43) $$;

select is(share_token_hash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'Token-Hash ist SHA-256 (wie im Server)');

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000008f1');
insert into t_ids values ('famB', create_family('Fremd', 'Fremd'));
insert into t_ids select 'catB', id from calendar_categories where family_id = pg_temp.id('famB') and key = 'waste';
insert into calendar_subscriptions (family_id, name, url) values (pg_temp.id('famB'), 'Fremdes Abo', 'https://example.com/b.ics');
insert into t_ids select 'subB', id from calendar_subscriptions where name = 'Fremdes Abo';

-- Eigene Familie (Administrator)
select pg_temp.login('00000000-0000-0000-0000-0000000008a1');
insert into t_ids values ('fam', create_family('Familie Wand', 'Papa'));
insert into t_ids select 'papa', id from family_members where family_id = pg_temp.id('fam');
insert into t_ids select 'waste', id from calendar_categories where family_id = pg_temp.id('fam') and key = 'waste';
insert into family_invitations (family_id, role, created_by) values (pg_temp.id('fam'), 'child', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = pg_temp.id('fam');

insert into calendar_events (family_id, title, description, starts_at, ends_at, created_by)
  values (pg_temp.id('fam'), 'Elternabend', 'Geheime Notiz', now() + interval '2 hours', now() + interval '3 hours', auth.uid());
insert into calendar_events (family_id, title, starts_at, ends_at, all_day, category_id, created_by)
  values (pg_temp.id('fam'), 'Restmüll', date_trunc('day', now()) + interval '1 day', date_trunc('day', now()) + interval '2 days', true, pg_temp.id('waste'), auth.uid());
insert into shopping_items (family_id, name) values (pg_temp.id('fam'), 'Milch');
insert into share_links (family_id, kind, name, token_hash, token_hint, created_by) values
  (pg_temp.id('fam'), 'display', 'Küche', share_token_hash(pg_temp.tok('d')), 'dddddd', auth.uid()),
  (pg_temp.id('fam'), 'calendar_feed', 'Google', share_token_hash(pg_temp.tok('f')), 'ffffff', auth.uid());
select is((select count(*)::int from share_links), 2, 'Administrator sieht die Links der Familie');

-- Kalender-Abos
select lives_ok($$ insert into calendar_subscriptions (family_id, name, url, category_id) values (pg_temp.id('fam'), 'Google', 'https://calendar.google.com/calendar/ical/x/basic.ics', pg_temp.id('waste')) $$, 'Eltern können einen Kalender verbinden');
insert into t_ids select 'sub', id from calendar_subscriptions where name = 'Google';
select throws_ok($$ insert into calendar_subscriptions (family_id, name, url) values (pg_temp.id('fam'), 'Unsicher', 'http://example.com/a.ics') $$,
  '23514', null, 'Nur https/webcal-Adressen');
select throws_ok($$ insert into calendar_subscriptions (family_id, name, url, category_id) values (pg_temp.id('fam'), 'X', 'https://example.com/a.ics', pg_temp.id('catB')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Keine fremde Kategorie');
select throws_ok($$ insert into calendar_events (family_id, title, starts_at, ends_at, subscription_id) values (pg_temp.id('fam'), 'X', now(), now(), pg_temp.id('subB')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Termin kann nicht an fremdes Abo gehängt werden');
insert into calendar_events (family_id, title, starts_at, ends_at, source, external_uid, subscription_id)
  values (pg_temp.id('fam'), 'Aus Google', now(), now() + interval '1 hour', 'ical', 'sub:x:1', pg_temp.id('sub'));
select is((select count(*)::int from calendar_subscriptions), 1, 'Fremde Abos sind unsichtbar');

-- Push & Einstellungen
select lives_ok($$ insert into push_subscriptions (family_id, member_id, endpoint, p256dh, auth) values (pg_temp.id('fam'), pg_temp.id('papa'), 'https://push.example.com/papa', 'k'||repeat('x', 20), 'authkey') $$, 'Eigenes Gerät anmelden');
select lives_ok($$ insert into notification_prefs (member_id, family_id, waste_time) values (pg_temp.id('papa'), pg_temp.id('fam'), '18:30') $$, 'Eigene Mitteilungs-Einstellungen');
select throws_ok($$ insert into notification_prefs (member_id, family_id, event_lead_minutes) values (pg_temp.id('papa'), pg_temp.id('fam'), 7) $$,
  '23514', null, 'Nur erlaubte Vorlaufzeiten');
select throws_ok($$ insert into notification_log (member_id, key) values (pg_temp.id('papa'), 'x') $$, '42501', null, 'Versandprotokoll schreibt nur der Server');

-- Kind: kein Zugriff auf Links, Abos und fremde Geräte
select pg_temp.login('00000000-0000-0000-0000-0000000008a2');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
insert into t_ids select 'mia', id from family_members where family_id = pg_temp.id('fam') and display_name = 'Mia';
select is((select count(*)::int from share_links), 0, 'Kind sieht keine geheimen Links');
select is((select count(*)::int from calendar_subscriptions), 0, 'Kind (nur Lesen) sieht die geheime Abo-Adresse nicht');
select throws_ok($$ insert into share_links (family_id, kind, name, token_hash, token_hint) values (pg_temp.id('fam'), 'display', 'X', share_token_hash('y'), 'yyyy') $$,
  '42501', null, 'Kind kann keinen Link erstellen');
select is((select count(*)::int from push_subscriptions) + (select count(*)::int from notification_prefs), 0, 'Kind sieht Papas Geräte und Einstellungen nicht');
select throws_ok($$ insert into push_subscriptions (family_id, member_id, endpoint, p256dh, auth) values (pg_temp.id('fam'), pg_temp.id('papa'), 'https://push.example.com/fake', 'kxxxxxxxxxxxxxx', 'authkey') $$,
  '42501', null, 'Kind kann kein Gerät für Papa anmelden');
select lives_ok($$ insert into notification_prefs (member_id, family_id, morning) values (pg_temp.id('mia'), pg_temp.id('fam'), true) $$, 'Kind stellt eigene Mitteilungen ein');

-- Fremde Person sieht nichts
select pg_temp.login('00000000-0000-0000-0000-0000000008f1');
select is((select count(*)::int from share_links where family_id = pg_temp.id('fam')), 0, 'Fremde sehen keine Links');
select is((select count(*)::int from push_subscriptions) + (select count(*)::int from notification_prefs), 0, 'Fremde sehen keine Geräte/Einstellungen');

-- Ohne Anmeldung: nur mit gültigem Token
select pg_temp.anon();
select is(display_data('falsch', now() - interval '1 day', now() + interval '3 days', current_date), null, 'Falscher Token liefert nichts');
select is((display_data(pg_temp.tok('d'), now() - interval '1 day', now() + interval '3 days', current_date) -> 'family' ->> 'name'), 'Familie Wand', 'Wanddisplay mit gültigem Token');
select is(jsonb_array_length(display_data(pg_temp.tok('d'), now() - interval '1 day', now() + interval '3 days', current_date) -> 'events'), 3, 'Wanddisplay enthält die Termine');
select ok(not (display_data(pg_temp.tok('d'), now() - interval '1 day', now() + interval '3 days', current_date) ?| array['transactions', 'documents', 'contacts', 'budgets']),
  'Wanddisplay enthält keine Finanzen/Dokumente/Kontakte');
select is((display_data(pg_temp.tok('d'), now() - interval '1 day', now() + interval '3 days', current_date) -> 'events' -> 0 ->> 'description'), null, 'Wanddisplay ohne Termin-Notizen');
select is(calendar_feed_data(pg_temp.tok('d')), null, 'Display-Token öffnet keinen Kalender-Feed');
select is(jsonb_array_length(calendar_feed_data(pg_temp.tok('f')) -> 'events'), 3, 'Kalender-Feed mit gültigem Token');
select throws_ok($$ select family_event_records(pg_temp.id('fam'), now(), now(), true) $$, '42501', null, 'Interne Funktion ist nicht öffentlich');

-- Widerrufen und Abo löschen
select pg_temp.login('00000000-0000-0000-0000-0000000008a1');
update share_links set revoked_at = now() where kind = 'display';
delete from calendar_subscriptions where id = pg_temp.id('sub');
select is((select count(*)::int from calendar_events where title = 'Aus Google'), 0, 'Abo löschen entfernt seine Termine');
select pg_temp.anon();
select is(display_data(pg_temp.tok('d'), now(), now() + interval '1 day', current_date), null, 'Widerrufener Link funktioniert nicht mehr');

select * from finish();
rollback;
