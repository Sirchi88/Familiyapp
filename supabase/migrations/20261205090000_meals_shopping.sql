-- =============================================================================
-- FAMILY HUB – Phase 3: Rezepte, Essensplan, Einkaufsliste, Vorräte
--
-- Mengen werden in normalisierten Einheiten gespeichert (kg → g, l → ml), damit
-- Zutaten, Einkaufsliste und Vorrat ohne Umrechnung zusammengeführt werden können.
-- =============================================================================

-- Feste Warengruppen (Reihenfolge = typischer Weg durch den Markt)
create or replace function public.is_product_category(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p in ('produce','bakery','dairy','meat','frozen','staples','canned','baking',
               'breakfast','snacks','drinks','drugstore','household','baby','other');
$$;

-- -----------------------------------------------------------------------------
-- Märkte (frei anlegbar; Artikel ohne Markt gelten als „überall“)
-- -----------------------------------------------------------------------------

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create unique index stores_family_name_idx on public.stores (family_id, lower(trim(name)));

-- -----------------------------------------------------------------------------
-- Produkte: verbindet Rezeptzutat ↔ Einkaufsartikel ↔ Vorrat und merkt sich
-- die gewählte Warengruppe/Einheit für die nächste Eingabe.
-- -----------------------------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null default 'other' check (public.is_product_category(category)),
  default_unit text check (char_length(default_unit) <= 12),
  default_store_id uuid references public.stores (id) on delete set null,
  use_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index products_family_name_idx on public.products (family_id, lower(trim(name)));
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Rezepte
-- -----------------------------------------------------------------------------

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text check (char_length(description) <= 2000),
  servings int not null default 4 check (servings between 1 and 50),
  prep_minutes int check (prep_minutes between 0 and 1440),
  cook_minutes int check (cook_minutes between 0 and 2880),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  steps text[] not null default '{}' check (cardinality(steps) <= 100),
  source_url text check (source_url ~ '^https?://' and char_length(source_url) <= 2000),
  image_url text check (image_url ~ '^https://' and char_length(image_url) <= 2000),
  favorite boolean not null default false,
  notes text check (char_length(notes) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_family_idx on public.recipes (family_id, title);
create trigger recipes_updated_at before update on public.recipes
  for each row execute function public.set_updated_at();

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  sort int not null default 0,
  product_id uuid references public.products (id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  quantity numeric(10, 2) check (quantity > 0),
  unit text check (char_length(unit) <= 12),
  note text check (char_length(note) <= 120)
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, sort);

-- -----------------------------------------------------------------------------
-- Essensplan
-- -----------------------------------------------------------------------------

create type public.meal_slot as enum ('breakfast', 'lunch', 'dinner', 'snack');

create table public.meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  date date not null,
  slot public.meal_slot not null default 'dinner',
  recipe_id uuid references public.recipes (id) on delete set null,
  title text check (char_length(trim(title)) between 1 and 140),
  servings int not null default 4 check (servings between 1 and 50),
  notes text check (char_length(notes) <= 1000),
  cooked_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_plan_has_content check (recipe_id is not null or title is not null)
);
create index meal_plan_family_date_idx on public.meal_plan_entries (family_id, date);
create trigger meal_plan_updated_at before update on public.meal_plan_entries
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Einkaufsliste
-- -----------------------------------------------------------------------------

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null default 'other' check (public.is_product_category(category)),
  quantity numeric(10, 2) check (quantity > 0),
  unit text check (char_length(unit) <= 12),
  store_id uuid references public.stores (id) on delete set null,
  note text check (char_length(note) <= 200),
  checked boolean not null default false,
  checked_at timestamptz,
  checked_by uuid references public.family_members (id) on delete set null,
  added_by uuid references public.family_members (id) on delete set null,
  source_meal_id uuid references public.meal_plan_entries (id) on delete set null,
  source_recipe_id uuid references public.recipes (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shopping_items_family_idx on public.shopping_items (family_id, checked, category);
create trigger shopping_items_updated_at before update on public.shopping_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Vorräte
-- -----------------------------------------------------------------------------

create type public.pantry_location as enum ('fridge', 'freezer', 'pantry', 'cellar', 'other');

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null default 'other' check (public.is_product_category(category)),
  location public.pantry_location not null default 'pantry',
  quantity numeric(10, 2) check (quantity >= 0),
  unit text check (char_length(unit) <= 12),
  min_quantity numeric(10, 2) check (min_quantity >= 0),
  best_before date,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pantry_items_family_idx on public.pantry_items (family_id, location);
create index pantry_items_name_idx on public.pantry_items (family_id, lower(name));
create trigger pantry_items_updated_at before update on public.pantry_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Verknüpfungen nur innerhalb derselben Familie
-- -----------------------------------------------------------------------------

create or replace function public.assert_same_family_meals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := true;
  v_product uuid;
begin
  if tg_table_name in ('recipe_ingredients', 'shopping_items', 'pantry_items') then
    v_product := new.product_id;
    v_ok := v_product is null or exists (select 1 from public.products p where p.id = v_product and p.family_id = new.family_id);
  end if;

  if v_ok and tg_table_name = 'products' then
    v_ok := new.default_store_id is null or exists (select 1 from public.stores s where s.id = new.default_store_id and s.family_id = new.family_id);
  elsif v_ok and tg_table_name = 'recipe_ingredients' then
    v_ok := exists (select 1 from public.recipes r where r.id = new.recipe_id and r.family_id = new.family_id);
  elsif v_ok and tg_table_name = 'meal_plan_entries' then
    v_ok := new.recipe_id is null or exists (select 1 from public.recipes r where r.id = new.recipe_id and r.family_id = new.family_id);
  elsif v_ok and tg_table_name = 'shopping_items' then
    v_ok := (new.store_id is null or exists (select 1 from public.stores s where s.id = new.store_id and s.family_id = new.family_id))
      and (new.source_meal_id is null or exists (select 1 from public.meal_plan_entries e where e.id = new.source_meal_id and e.family_id = new.family_id))
      and (new.source_recipe_id is null or exists (select 1 from public.recipes r where r.id = new.source_recipe_id and r.family_id = new.family_id))
      and (new.checked_by is null or exists (select 1 from public.family_members m where m.id = new.checked_by and m.family_id = new.family_id))
      and (new.added_by is null or exists (select 1 from public.family_members m where m.id = new.added_by and m.family_id = new.family_id));
  end if;

  if not v_ok then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;

create trigger products_same_family before insert or update on public.products
  for each row execute function public.assert_same_family_meals();
create trigger recipe_ingredients_same_family before insert or update on public.recipe_ingredients
  for each row execute function public.assert_same_family_meals();
create trigger meal_plan_same_family before insert or update on public.meal_plan_entries
  for each row execute function public.assert_same_family_meals();
create trigger shopping_items_same_family before insert or update on public.shopping_items
  for each row execute function public.assert_same_family_meals();
create trigger pantry_items_same_family before insert or update on public.pantry_items
  for each row execute function public.assert_same_family_meals();

-- -----------------------------------------------------------------------------
-- Prozess A: Einkauf abschließen → Vorrat auffüllen
-- -----------------------------------------------------------------------------

create or replace function public.pantry_location_for(p_category text)
returns public.pantry_location
language sql
immutable
set search_path = ''
as $$
  select case
    when p_category = 'frozen' then 'freezer'::public.pantry_location
    when p_category in ('dairy', 'meat') then 'fridge'::public.pantry_location
    when p_category in ('drugstore', 'household', 'baby', 'other') then 'other'::public.pantry_location
    else 'pantry'::public.pantry_location
  end;
$$;

-- Erhöht einen passenden Vorratseintrag (gleicher Name + gleiche Einheit) oder legt ihn an.
create or replace function public.pantry_add(
  p_family_id uuid, p_name text, p_quantity numeric, p_unit text, p_category text, p_product_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.pantry_items
   where family_id = p_family_id
     and lower(trim(name)) = lower(trim(p_name))
     and coalesce(unit, '') = coalesce(p_unit, '')
   order by best_before nulls last
   limit 1
   for update;

  if v_id is not null then
    update public.pantry_items
       set quantity = case when p_quantity is null then quantity else coalesce(quantity, 0) + p_quantity end,
           product_id = coalesce(product_id, p_product_id)
     where id = v_id;
  else
    insert into public.pantry_items (family_id, product_id, name, category, location, quantity, unit)
    values (p_family_id, p_product_id, trim(p_name), p_category, public.pantry_location_for(p_category), p_quantity, p_unit);
  end if;
end;
$$;

create or replace function public.finish_shopping(p_family_id uuid, p_to_pantry boolean default true)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
  v_count int := 0;
begin
  if not public.has_module_access(p_family_id, 'shopping', 'write') then
    raise exception 'Dafür fehlt dir die Berechtigung';
  end if;

  for r in
    select * from public.shopping_items where family_id = p_family_id and checked for update
  loop
    -- Drogerie-/Haushaltsartikel nur übernehmen, wenn eine Menge angegeben ist
    if p_to_pantry and (r.category not in ('drugstore', 'household') or r.quantity is not null) then
      perform public.pantry_add(p_family_id, r.name, r.quantity, r.unit, r.category, r.product_id);
    end if;
    v_count := v_count + 1;
  end loop;

  delete from public.shopping_items where family_id = p_family_id and checked;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Prozess A: Gericht als gekocht markieren → optional Vorrat verringern
-- -----------------------------------------------------------------------------

create or replace function public.cook_meal(p_entry_id uuid, p_deduct boolean default true)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entry public.meal_plan_entries;
  v_recipe public.recipes;
  v_factor numeric;
  r record;
  v_count int := 0;
begin
  select * into v_entry from public.meal_plan_entries where id = p_entry_id for update;
  if not found then
    raise exception 'Eintrag nicht gefunden';
  end if;
  if not public.has_module_access(v_entry.family_id, 'meals', 'write') then
    raise exception 'Dafür fehlt dir die Berechtigung';
  end if;
  if v_entry.cooked_at is not null then
    return 0;
  end if;

  update public.meal_plan_entries set cooked_at = now() where id = v_entry.id;

  if p_deduct and v_entry.recipe_id is not null
     and public.has_module_access(v_entry.family_id, 'shopping', 'write') then
    select * into v_recipe from public.recipes where id = v_entry.recipe_id;
    v_factor := v_entry.servings::numeric / greatest(v_recipe.servings, 1);
    for r in select * from public.recipe_ingredients where recipe_id = v_recipe.id and quantity is not null loop
      update public.pantry_items
         set quantity = greatest(quantity - round(r.quantity * v_factor, 2), 0)
       where id = (
         select id from public.pantry_items
          where family_id = v_entry.family_id
            and lower(trim(name)) = lower(trim(r.name))
            and coalesce(unit, '') = coalesce(r.unit, '')
            and quantity is not null
          order by best_before nulls last
          limit 1);
      if found then
        v_count := v_count + 1;
      end if;
    end loop;
  end if;
  return v_count;
end;
$$;

grant execute on function public.finish_shopping(uuid, boolean) to authenticated;
grant execute on function public.cook_meal(uuid, boolean) to authenticated;
grant execute on function public.pantry_add(uuid, text, numeric, text, text, uuid) to authenticated;

-- =============================================================================
-- Row Level Security
-- =============================================================================

alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.meal_plan_entries enable row level security;
alter table public.shopping_items enable row level security;
alter table public.pantry_items enable row level security;

-- Produkte werden von Essen und Einkauf gemeinsam genutzt
create policy products_select on public.products for select to authenticated
  using (public.has_module_access(family_id, 'meals', 'read') or public.has_module_access(family_id, 'shopping', 'read'));
create policy products_write on public.products for all to authenticated
  using (public.has_module_access(family_id, 'meals', 'write') or public.has_module_access(family_id, 'shopping', 'write'))
  with check (public.has_module_access(family_id, 'meals', 'write') or public.has_module_access(family_id, 'shopping', 'write'));

-- Essen & Rezepte
create policy recipes_select on public.recipes for select to authenticated
  using (public.has_module_access(family_id, 'meals', 'read'));
create policy recipes_write on public.recipes for all to authenticated
  using (public.has_module_access(family_id, 'meals', 'write'))
  with check (public.has_module_access(family_id, 'meals', 'write'));

create policy recipe_ingredients_select on public.recipe_ingredients for select to authenticated
  using (public.has_module_access(family_id, 'meals', 'read'));
create policy recipe_ingredients_write on public.recipe_ingredients for all to authenticated
  using (public.has_module_access(family_id, 'meals', 'write'))
  with check (public.has_module_access(family_id, 'meals', 'write'));

create policy meal_plan_select on public.meal_plan_entries for select to authenticated
  using (public.has_module_access(family_id, 'meals', 'read'));
create policy meal_plan_write on public.meal_plan_entries for all to authenticated
  using (public.has_module_access(family_id, 'meals', 'write'))
  with check (public.has_module_access(family_id, 'meals', 'write'));

-- Einkauf & Vorräte
create policy stores_select on public.stores for select to authenticated
  using (public.has_module_access(family_id, 'shopping', 'read'));
create policy stores_write on public.stores for all to authenticated
  using (public.has_module_access(family_id, 'shopping', 'write'))
  with check (public.has_module_access(family_id, 'shopping', 'write'));

create policy shopping_items_select on public.shopping_items for select to authenticated
  using (public.has_module_access(family_id, 'shopping', 'read'));
create policy shopping_items_write on public.shopping_items for all to authenticated
  using (public.has_module_access(family_id, 'shopping', 'write'))
  with check (public.has_module_access(family_id, 'shopping', 'write'));

create policy pantry_items_select on public.pantry_items for select to authenticated
  using (public.has_module_access(family_id, 'shopping', 'read'));
create policy pantry_items_write on public.pantry_items for all to authenticated
  using (public.has_module_access(family_id, 'shopping', 'write'))
  with check (public.has_module_access(family_id, 'shopping', 'write'));
