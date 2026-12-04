-- Berechtigungs- und Funktionstests für Essen, Rezepte, Einkauf, Vorrat (Phase 3)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(30);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'p3-eltern@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c2', 'p3-kind@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c3', 'p3-oma@test.local', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d1', 'p3-fremd@test.local', '{}', 'authenticated', 'authenticated');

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
create or replace function pg_temp.id(p_k text) returns uuid language sql as $$ select v from t_ids where k = p_k $$;

select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
insert into t_ids values ('famB', create_family('Fremd', 'Fremd'));
insert into recipes (family_id, title) values (pg_temp.id('famB'), 'Fremdrezept');
insert into t_ids select 'recipeB', id from recipes where title = 'Fremdrezept';

select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
insert into t_ids values ('fam', create_family('Familie Koch', 'Papa'));
insert into family_invitations (family_id, role, created_by) values
  (pg_temp.id('fam'), 'child', auth.uid()), (pg_temp.id('fam'), 'caregiver', auth.uid());
insert into t_codes select role::text, code from family_invitations where family_id = pg_temp.id('fam');

-- Rezept mit Zutaten
insert into recipes (family_id, title, servings) values (pg_temp.id('fam'), 'Spaghetti Bolognese', 4);
insert into t_ids select 'recipe', id from recipes where title = 'Spaghetti Bolognese';
insert into recipe_ingredients (recipe_id, family_id, sort, name, quantity, unit) values
  (pg_temp.id('recipe'), pg_temp.id('fam'), 0, 'Spaghetti', 500, 'g'),
  (pg_temp.id('recipe'), pg_temp.id('fam'), 1, 'Hackfleisch', 400, 'g'),
  (pg_temp.id('recipe'), pg_temp.id('fam'), 2, 'Salz', null, null);
select is((select count(*)::int from recipe_ingredients), 3, 'Eltern legen Rezept mit Zutaten an');

select throws_ok($$ insert into recipe_ingredients (recipe_id, family_id, name) values (pg_temp.id('recipeB'), pg_temp.id('fam'), 'X') $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Zutat für fremdes Rezept wird abgelehnt');
select throws_ok($$ insert into meal_plan_entries (family_id, date, recipe_id) values (pg_temp.id('fam'), '2026-12-07', pg_temp.id('recipeB')) $$,
  'P0001', 'Verknüpfter Datensatz gehört nicht zu dieser Familie', 'Fremdes Rezept kann nicht eingeplant werden');
select throws_ok($$ insert into meal_plan_entries (family_id, date) values (pg_temp.id('fam'), '2026-12-07') $$,
  '23514', null, 'Planeintrag braucht Rezept oder Titel');
select throws_ok($$ insert into shopping_items (family_id, name, category) values (pg_temp.id('fam'), 'X', 'quatsch') $$,
  '23514', null, 'Unbekannte Warengruppe wird abgelehnt');

-- Essensplan: 8 Portionen → doppelte Menge
insert into meal_plan_entries (family_id, date, slot, recipe_id, servings) values (pg_temp.id('fam'), '2026-12-07', 'dinner', pg_temp.id('recipe'), 8);
insert into t_ids select 'meal', id from meal_plan_entries where recipe_id = pg_temp.id('recipe');

-- Märkte, Einkauf
insert into stores (family_id, name, color) values (pg_temp.id('fam'), 'Lidl', '#ca8a04');
select throws_ok($$ insert into stores (family_id, name, color) values (pg_temp.id('fam'), ' lidl ', '#000000') $$,
  '23505', null, 'Markt nicht doppelt anlegbar');

insert into pantry_items (family_id, name, category, location, quantity, unit) values
  (pg_temp.id('fam'), 'Spaghetti', 'staples', 'pantry', 200, 'g');
insert into shopping_items (family_id, name, category, quantity, unit, checked) values
  (pg_temp.id('fam'), 'Spaghetti', 'staples', 1000, 'g', true),
  (pg_temp.id('fam'), 'Hackfleisch', 'meat', 800, 'g', true),
  (pg_temp.id('fam'), 'Spülmittel', 'household', null, null, true),
  (pg_temp.id('fam'), 'Brot', 'bakery', 1, 'Stk', false);

-- Fremde Familie
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from recipes), 1, 'Fremde Familie sieht nur eigene Rezepte');
select is((select count(*)::int from shopping_items), 0, 'Fremde Einkaufsliste unsichtbar');
select is((select count(*)::int from pantry_items), 0, 'Fremder Vorrat unsichtbar');
select is((select count(*)::int from stores), 0, 'Fremde Märkte unsichtbar');
select throws_ok($$ select finish_shopping(pg_temp.id('fam'), true) $$, 'P0001', 'Dafür fehlt dir die Berechtigung', 'Fremder kann Einkauf nicht abschließen');
select throws_ok($$ select cook_meal(pg_temp.id('meal'), true) $$, 'P0001', 'Eintrag nicht gefunden', 'Fremder kann nicht kochen');
update shopping_items set checked = false;
delete from recipes where id = pg_temp.id('recipe');
select pg_temp.logout();
select is((select count(*)::int from shopping_items where family_id = pg_temp.id('fam') and checked), 3, 'Fremder konnte nichts ändern');
select is((select count(*)::int from recipes where id = pg_temp.id('recipe')), 1, 'Fremder konnte Rezept nicht löschen');

-- Kind: Einkauf ja, Rezepte nur lesen
select pg_temp.login('00000000-0000-0000-0000-0000000000c2');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'child'), 'Mia') $$, 'Kind tritt bei');
select is((select count(*)::int from recipes), 1, 'Kind sieht Rezepte');
select throws_ok($$ insert into recipes (family_id, title) values (pg_temp.id('fam'), 'Nur Nachtisch') $$, '42501', null, 'Kind kann keine Rezepte anlegen');
select throws_ok($$ select cook_meal(pg_temp.id('meal'), true) $$, 'P0001', null, 'Kind kann Essensplan nicht ändern');
select lives_ok($$ insert into shopping_items (family_id, name, category) values (pg_temp.id('fam'), 'Gummibärchen', 'snacks') $$, 'Kind setzt Artikel auf die Liste');

-- Einkauf abschließen → Vorrat
select is(finish_shopping(pg_temp.id('fam'), true), 3, 'Drei abgehakte Artikel werden abgeschlossen');
select is((select count(*)::int from shopping_items), 2, 'Offene Artikel bleiben auf der Liste');
select is((select quantity from pantry_items where name = 'Spaghetti'), 1200.00::numeric, 'Vorhandener Vorrat wird aufgestockt');
select is((select location::text from pantry_items where name = 'Hackfleisch'), 'fridge', 'Neuer Vorrat landet am passenden Ort');
select is((select count(*)::int from pantry_items where name = 'Spülmittel'), 0, 'Haushaltsartikel ohne Menge werden nicht übernommen');

-- Kochen → Vorrat verringern (Eltern)
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select is(cook_meal(pg_temp.id('meal'), true), 2, 'Zwei Zutaten werden vom Vorrat abgezogen');
select is((select quantity from pantry_items where name = 'Spaghetti'), 200.00::numeric, '8 Portionen = 1000 g Spaghetti abgezogen');
select is((select quantity from pantry_items where name = 'Hackfleisch'), 0.00::numeric, 'Vorrat wird nicht negativ');
select is(cook_meal(pg_temp.id('meal'), true), 0, 'Zweites Kochen zieht nichts mehr ab');

-- Betreuung: kein Zugriff
select pg_temp.login('00000000-0000-0000-0000-0000000000c3');
select lives_ok($$ select accept_invitation((select code from t_codes where role = 'caregiver'), 'Oma') $$, 'Betreuung tritt bei');
select is((select count(*)::int from recipes) + (select count(*)::int from shopping_items), 0, 'Betreuung sieht standardmäßig weder Rezepte noch Einkauf');

select * from finish();
rollback;
