-- =============================================================================
-- Phase 5: Ausflüge in der Umgebung, Lieblingsorte, Packlisten mit Vorlagen
-- Keine externen Karten-/Orts-Dienste: Entfernung, Fahrzeit, Preise und
-- Öffnungszeiten sind ausschließlich eigene Angaben der Familie.
-- =============================================================================

create type public.place_setting as enum ('indoor', 'outdoor', 'mixed');
create type public.outing_status as enum ('idea', 'planned', 'done', 'cancelled');

create or replace function public.is_place_category(p text)
returns boolean
language sql
immutable
as $$
  select p in ('playground', 'nature', 'hiking', 'swimming', 'animals', 'museum', 'leisure_park',
               'sports', 'food', 'culture', 'shopping', 'other');
$$;

-- -----------------------------------------------------------------------------
-- Orte (Ausflugsziele)
-- -----------------------------------------------------------------------------

create table public.places (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  category text not null default 'other' check (public.is_place_category(category)),
  setting public.place_setting not null default 'mixed',
  address text check (char_length(address) <= 200),
  website text check (website is null or (website ~ '^https?://' and char_length(website) <= 500)),
  distance_km numeric(6, 1) check (distance_km is null or (distance_km >= 0 and distance_km < 10000)),
  drive_minutes int check (drive_minutes is null or drive_minutes between 0 and 1440),
  min_age smallint check (min_age is null or min_age between 0 and 18),
  cost_note text check (char_length(cost_note) <= 200),
  opening_note text check (char_length(opening_note) <= 300),
  notes text check (char_length(notes) <= 2000),
  favorite boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index places_name_unique on public.places (family_id, lower(trim(name)));
create trigger places_updated_at before update on public.places
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Ausflüge (Idee → geplant → erlebt)
-- -----------------------------------------------------------------------------

create table public.outings (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  place_id uuid references public.places (id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 140),
  date date,
  start_time time,
  end_time time,
  status public.outing_status not null default 'planned',
  participant_ids uuid[] not null default '{}',
  notes text check (char_length(notes) <= 2000),
  calendar_event_id uuid references public.calendar_events (id) on delete set null,
  transaction_id uuid references public.transactions (id) on delete set null,
  rating smallint check (rating is null or rating between 1 and 5),
  memory text check (char_length(memory) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint outings_planned_needs_date check (status in ('idea', 'cancelled') or date is not null),
  constraint outings_time_order check (start_time is null or end_time is null or end_time >= start_time)
);
create index outings_family_date_idx on public.outings (family_id, date);
create index outings_place_idx on public.outings (place_id);
create trigger outings_updated_at before update on public.outings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Packlisten: Vorlagen und Listen je Ausflug
-- -----------------------------------------------------------------------------

create table public.packing_templates (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  key text,
  name text not null check (char_length(trim(name)) between 1 and 60),
  auto_apply boolean not null default false,  -- wird bei jedem neuen Ausflug automatisch übernommen
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, key)
);
create unique index packing_templates_name_unique on public.packing_templates (family_id, lower(trim(name)));
create trigger packing_templates_updated_at before update on public.packing_templates
  for each row execute function public.set_updated_at();

create table public.packing_template_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  template_id uuid not null references public.packing_templates (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  sort int not null default 0
);
create index packing_template_items_template_idx on public.packing_template_items (template_id, sort);

create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  outing_id uuid not null references public.outings (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  member_id uuid references public.family_members (id) on delete set null,
  packed boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index packing_items_outing_idx on public.packing_items (outing_id, sort);
create unique index packing_items_name_unique on public.packing_items (outing_id, lower(trim(name)));

-- -----------------------------------------------------------------------------
-- Verknüpfungen nur innerhalb derselben Familie
-- -----------------------------------------------------------------------------

create or replace function public.assert_same_family_outings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := true;
begin
  if tg_table_name = 'outings' then
    v_ok := (new.place_id is null or exists (select 1 from public.places p where p.id = new.place_id and p.family_id = new.family_id))
      and (new.calendar_event_id is null or exists (select 1 from public.calendar_events e where e.id = new.calendar_event_id and e.family_id = new.family_id))
      and (new.transaction_id is null or exists (select 1 from public.transactions t where t.id = new.transaction_id and t.family_id = new.family_id))
      and not exists (
        select 1 from unnest(new.participant_ids) as pid
        where not exists (select 1 from public.family_members m where m.id = pid and m.family_id = new.family_id));
  elsif tg_table_name = 'packing_template_items' then
    v_ok := exists (select 1 from public.packing_templates t where t.id = new.template_id and t.family_id = new.family_id);
  elsif tg_table_name = 'packing_items' then
    v_ok := exists (select 1 from public.outings o where o.id = new.outing_id and o.family_id = new.family_id)
      and (new.member_id is null or exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id));
  end if;
  if not v_ok then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;

create trigger outings_same_family before insert or update on public.outings
  for each row execute function public.assert_same_family_outings();
create trigger packing_template_items_same_family before insert or update on public.packing_template_items
  for each row execute function public.assert_same_family_outings();
create trigger packing_items_same_family before insert or update on public.packing_items
  for each row execute function public.assert_same_family_outings();

-- -----------------------------------------------------------------------------
-- Vorlage auf einen Ausflug anwenden (vorhandene Einträge bleiben, keine Duplikate)
-- -----------------------------------------------------------------------------

create or replace function public.apply_packing_template(p_outing_id uuid, p_template_id uuid)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_family uuid;
  v_count int;
  v_sort int;
begin
  select family_id into v_family from public.outings where id = p_outing_id;
  if v_family is null or not public.has_module_access(v_family, 'trips', 'write') then
    raise exception 'Ausflug nicht gefunden';
  end if;
  if not exists (select 1 from public.packing_templates where id = p_template_id and family_id = v_family) then
    raise exception 'Vorlage nicht gefunden';
  end if;
  select coalesce(max(sort), 0) into v_sort from public.packing_items where outing_id = p_outing_id;
  insert into public.packing_items (family_id, outing_id, name, sort)
  select v_family, p_outing_id, trim(i.name), v_sort + row_number() over (order by i.sort, i.name)
    from public.packing_template_items i
   where i.template_id = p_template_id
  on conflict (outing_id, lower(trim(name))) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
grant execute on function public.apply_packing_template(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Startvorlagen (frei änderbar oder löschbar)
-- -----------------------------------------------------------------------------

create or replace function public.seed_packing_defaults(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_items text[];
  r record;
begin
  for r in
    select * from (values
      ('day_trip', 'Tagesausflug', true, 1,
        array['Trinkflaschen', 'Snacks', 'Sonnencreme', 'Kopfbedeckung', 'Regenjacken', 'Wechselkleidung', 'Feuchttücher', 'Pflaster', 'Powerbank', 'Geldbeutel']),
      ('small_kids', 'Mit Kleinkind', true, 2,
        array['Windeln', 'Wickelunterlage', 'Kinderwagen oder Trage', 'Kuscheltier', 'Schnuller', 'Ersatzbody', 'Müllbeutel']),
      ('swimming', 'Schwimmbad & Badesee', false, 3,
        array['Badesachen', 'Handtücher', 'Schwimmflügel', 'Badeschuhe', 'Duschgel', 'Haarbürste', 'Wasserspielzeug']),
      ('hiking', 'Wandern', false, 4,
        array['Wanderschuhe', 'Rucksack', 'Brotzeit', 'Zeckenschutz', 'Taschenmesser', 'Sitzunterlage'])
    ) as t(key, name, auto_apply, sort, items)
  loop
    insert into public.packing_templates (family_id, key, name, auto_apply, sort)
    values (p_family_id, r.key, r.name, r.auto_apply, r.sort)
    on conflict (family_id, key) do nothing
    returning id into v_id;
    if v_id is not null then
      insert into public.packing_template_items (family_id, template_id, name, sort)
      select p_family_id, v_id, n, o from unnest(r.items) with ordinality as u(n, o);
    end if;
  end loop;
end;
$$;
revoke all on function public.seed_packing_defaults(uuid) from public, anon, authenticated;

select public.seed_packing_defaults(id) from public.families;

create or replace function public.on_family_created_outings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_packing_defaults(new.id);
  return new;
end;
$$;
create trigger families_seed_outings after insert on public.families
  for each row execute function public.on_family_created_outings();

-- =============================================================================
-- Row Level Security – alles über das Modul „trips“
-- (Kinder standardmäßig lesend, Betreuung ohne Zugriff)
-- =============================================================================

alter table public.places enable row level security;
alter table public.outings enable row level security;
alter table public.packing_templates enable row level security;
alter table public.packing_template_items enable row level security;
alter table public.packing_items enable row level security;

create policy places_select on public.places for select to authenticated
  using (public.has_module_access(family_id, 'trips', 'read'));
create policy places_write on public.places for all to authenticated
  using (public.has_module_access(family_id, 'trips', 'write'))
  with check (public.has_module_access(family_id, 'trips', 'write'));

create policy outings_select on public.outings for select to authenticated
  using (public.has_module_access(family_id, 'trips', 'read'));
create policy outings_write on public.outings for all to authenticated
  using (public.has_module_access(family_id, 'trips', 'write'))
  with check (public.has_module_access(family_id, 'trips', 'write'));

create policy packing_templates_select on public.packing_templates for select to authenticated
  using (public.has_module_access(family_id, 'trips', 'read'));
create policy packing_templates_write on public.packing_templates for all to authenticated
  using (public.has_module_access(family_id, 'trips', 'write'))
  with check (public.has_module_access(family_id, 'trips', 'write'));

create policy packing_template_items_select on public.packing_template_items for select to authenticated
  using (public.has_module_access(family_id, 'trips', 'read'));
create policy packing_template_items_write on public.packing_template_items for all to authenticated
  using (public.has_module_access(family_id, 'trips', 'write'))
  with check (public.has_module_access(family_id, 'trips', 'write'));

create policy packing_items_select on public.packing_items for select to authenticated
  using (public.has_module_access(family_id, 'trips', 'read'));
create policy packing_items_write on public.packing_items for all to authenticated
  using (public.has_module_access(family_id, 'trips', 'write'))
  with check (public.has_module_access(family_id, 'trips', 'write'));
