-- =============================================================================
-- FAMILY HUB – Phase 2: Kalender, Termine, Aufgaben, Haushalt, Räume
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Bundesland der Familie (Feiertage & Schulferien), in den Einstellungen änderbar
-- -----------------------------------------------------------------------------

alter table public.families
  add column state_code text not null default 'BY'
  check (state_code in ('BW','BY','BE','BB','HB','HH','HE','MV','NI','NW','RP','SL','SN','ST','SH','TH'));

-- -----------------------------------------------------------------------------
-- Kalenderkategorien
-- -----------------------------------------------------------------------------

create table public.calendar_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  key text,                       -- stabiler Schlüssel für Standardkategorien (z. B. 'waste')
  name text not null check (char_length(trim(name)) between 1 and 40),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  constraint calendar_categories_key_unique unique (family_id, key)
);

create index calendar_categories_family_idx on public.calendar_categories (family_id);

-- -----------------------------------------------------------------------------
-- Termine
-- Zeitpunkte als timestamptz. Ganztägige Termine: starts_at = 00:00 Ortszeit des
-- ersten Tages, ends_at = 00:00 Ortszeit des Folgetags nach dem letzten Tag.
-- Wiederholung als RFC-5545-Teilmenge (FREQ, INTERVAL, BYDAY, COUNT, UNTIL),
-- Ausnahmen als Liste ausgelassener Termin-Tage.
-- -----------------------------------------------------------------------------

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text check (char_length(description) <= 4000),
  location text check (char_length(location) <= 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  category_id uuid references public.calendar_categories (id) on delete set null,
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  recurrence_rule text check (recurrence_rule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$'),
  recurrence_until date,          -- abgeleitet, für effiziente Bereichsabfragen
  recurrence_exceptions date[] not null default '{}',
  -- Einzelne geänderte Vorkommen einer Serie
  recurrence_parent_id uuid references public.calendar_events (id) on delete cascade,
  recurrence_date date,
  reminder_minutes int[] not null default '{}',
  dropoff_member_id uuid references public.family_members (id) on delete set null,
  pickup_member_id uuid references public.family_members (id) on delete set null,
  source text not null default 'manual' check (source in ('manual', 'ical', 'google')),
  external_uid text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_time_order check (ends_at >= starts_at),
  constraint calendar_events_external_unique unique (family_id, source, external_uid),
  constraint calendar_events_override_consistent check (
    (recurrence_parent_id is null) = (recurrence_date is null)
  )
);

create index calendar_events_family_range_idx on public.calendar_events (family_id, starts_at, ends_at);
create index calendar_events_recurring_idx on public.calendar_events (family_id, recurrence_until)
  where recurrence_rule is not null;
create index calendar_events_parent_idx on public.calendar_events (recurrence_parent_id)
  where recurrence_parent_id is not null;

create trigger calendar_events_updated_at
  before update on public.calendar_events
  for each row execute function public.set_updated_at();

-- Zugeordnete Familienmitglieder
create table public.calendar_event_members (
  event_id uuid not null references public.calendar_events (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  primary key (event_id, member_id)
);

create index calendar_event_members_member_idx on public.calendar_event_members (member_id);
create index calendar_event_members_family_idx on public.calendar_event_members (family_id);

-- Kommentare
create table public.calendar_event_comments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.calendar_events (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  author_member_id uuid references public.family_members (id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index calendar_event_comments_event_idx on public.calendar_event_comments (event_id, created_at);

-- -----------------------------------------------------------------------------
-- Räume
-- -----------------------------------------------------------------------------

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  icon text not null default 'home',
  notes text check (char_length(notes) <= 2000),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index rooms_family_idx on public.rooms (family_id, sort);

create trigger rooms_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Aufgaben (Haushalt, Reinigung, Pflanzen, Wartung, Folgeaufgaben)
-- -----------------------------------------------------------------------------

create type public.task_kind as enum ('task', 'cleaning', 'plants', 'maintenance', 'project');
create type public.task_priority as enum ('low', 'normal', 'high');
create type public.task_status as enum ('open', 'done');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text check (char_length(description) <= 4000),
  kind public.task_kind not null default 'task',
  priority public.task_priority not null default 'normal',
  status public.task_status not null default 'open',
  room_id uuid references public.rooms (id) on delete set null,
  due_date date,
  recurrence_rule text check (recurrence_rule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$'),
  reminder_minutes int[] not null default '{}',
  points int not null default 0 check (points between 0 and 1000),
  source_event_id uuid references public.calendar_events (id) on delete set null,
  completed_at timestamptz,
  completed_by uuid references public.family_members (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_recurring_needs_due check (recurrence_rule is null or due_date is not null),
  constraint tasks_done_consistent check ((status = 'done') = (completed_at is not null))
);

create index tasks_family_status_due_idx on public.tasks (family_id, status, due_date);
create index tasks_room_idx on public.tasks (room_id) where room_id is not null;
create index tasks_source_event_idx on public.tasks (source_event_id) where source_event_id is not null;

create trigger tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.task_assignments (
  task_id uuid not null references public.tasks (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  primary key (task_id, member_id)
);

create index task_assignments_member_idx on public.task_assignments (member_id);
create index task_assignments_family_idx on public.task_assignments (family_id);

-- Erledigungshistorie (auch für wiederkehrende Aufgaben und spätere Punkte)
create table public.task_completions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid references public.family_members (id) on delete set null,
  due_date date,
  points int not null default 0,
  completed_at timestamptz not null default now()
);

create index task_completions_family_idx on public.task_completions (family_id, completed_at desc);
create index task_completions_task_idx on public.task_completions (task_id, completed_at desc);

-- -----------------------------------------------------------------------------
-- Konsistenz: Verknüpfte Datensätze müssen zur selben Familie gehören
-- -----------------------------------------------------------------------------

create or replace function public.assert_same_family()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := true;
begin
  if tg_table_name = 'calendar_events' then
    v_ok := (new.category_id is null or exists (select 1 from public.calendar_categories c where c.id = new.category_id and c.family_id = new.family_id))
      and (new.dropoff_member_id is null or exists (select 1 from public.family_members m where m.id = new.dropoff_member_id and m.family_id = new.family_id))
      and (new.pickup_member_id is null or exists (select 1 from public.family_members m where m.id = new.pickup_member_id and m.family_id = new.family_id))
      and (new.recurrence_parent_id is null or exists (select 1 from public.calendar_events e where e.id = new.recurrence_parent_id and e.family_id = new.family_id));
  elsif tg_table_name = 'calendar_event_members' then
    v_ok := exists (select 1 from public.calendar_events e where e.id = new.event_id and e.family_id = new.family_id)
      and exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id);
  elsif tg_table_name = 'calendar_event_comments' then
    v_ok := exists (select 1 from public.calendar_events e where e.id = new.event_id and e.family_id = new.family_id)
      and (new.author_member_id is null or exists (select 1 from public.family_members m where m.id = new.author_member_id and m.family_id = new.family_id));
  elsif tg_table_name = 'tasks' then
    v_ok := (new.room_id is null or exists (select 1 from public.rooms r where r.id = new.room_id and r.family_id = new.family_id))
      and (new.source_event_id is null or exists (select 1 from public.calendar_events e where e.id = new.source_event_id and e.family_id = new.family_id))
      and (new.completed_by is null or exists (select 1 from public.family_members m where m.id = new.completed_by and m.family_id = new.family_id));
  elsif tg_table_name = 'task_assignments' then
    v_ok := exists (select 1 from public.tasks t where t.id = new.task_id and t.family_id = new.family_id)
      and exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id);
  elsif tg_table_name = 'task_completions' then
    v_ok := exists (select 1 from public.tasks t where t.id = new.task_id and t.family_id = new.family_id);
  end if;

  if not v_ok then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;

create trigger calendar_events_same_family before insert or update on public.calendar_events
  for each row execute function public.assert_same_family();
create trigger calendar_event_members_same_family before insert or update on public.calendar_event_members
  for each row execute function public.assert_same_family();
create trigger calendar_event_comments_same_family before insert or update on public.calendar_event_comments
  for each row execute function public.assert_same_family();
create trigger tasks_same_family before insert or update on public.tasks
  for each row execute function public.assert_same_family();
create trigger task_assignments_same_family before insert or update on public.task_assignments
  for each row execute function public.assert_same_family();
create trigger task_completions_same_family before insert or update on public.task_completions
  for each row execute function public.assert_same_family();

-- -----------------------------------------------------------------------------
-- Aufgabe erledigen (atomar): Historie schreiben und – bei Wiederholung – den
-- nächsten Fälligkeitstermin setzen. Läuft mit den Rechten des Aufrufers (RLS).
-- -----------------------------------------------------------------------------

create or replace function public.complete_task(p_task_id uuid, p_next_due date default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_member uuid;
begin
  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Aufgabe nicht gefunden';
  end if;
  if not public.has_module_access(v_task.family_id, 'household', 'write') then
    raise exception 'Dafür fehlt dir die Berechtigung';
  end if;
  if v_task.status = 'done' then
    return;
  end if;

  v_member := public.current_member_id(v_task.family_id);

  insert into public.task_completions (task_id, family_id, member_id, due_date, points)
  values (v_task.id, v_task.family_id, v_member, v_task.due_date, v_task.points);

  if v_task.recurrence_rule is not null and p_next_due is not null then
    if p_next_due <= v_task.due_date then
      raise exception 'Der nächste Termin muss nach dem aktuellen liegen';
    end if;
    update public.tasks set due_date = p_next_due where id = v_task.id;
  else
    update public.tasks
      set status = 'done', completed_at = now(), completed_by = v_member
      where id = v_task.id;
  end if;
end;
$$;

create or replace function public.reopen_task(p_task_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.tasks
    set status = 'open', completed_at = null, completed_by = null
    where id = p_task_id and status = 'done';
  delete from public.task_completions
    where id = (select id from public.task_completions where task_id = p_task_id
                order by completed_at desc limit 1);
end;
$$;

-- -----------------------------------------------------------------------------
-- Standarddaten je Familie (Kategorien, Räume) – frei änderbar, keine Demo-Inhalte
-- -----------------------------------------------------------------------------

create or replace function public.seed_family_defaults(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.calendar_categories (family_id, key, name, color, sort) values
    (p_family_id, 'family',   'Familie',            '#2f6fed', 1),
    (p_family_id, 'work',     'Arbeit & Schicht',   '#64748b', 2),
    (p_family_id, 'school',   'Kita & Schule',      '#d4a017', 3),
    (p_family_id, 'health',   'Arzt & Gesundheit',  '#e0457b', 4),
    (p_family_id, 'leisure',  'Freizeit & Sport',   '#16a34a', 5),
    (p_family_id, 'birthday', 'Geburtstage',        '#ea7a1c', 6),
    (p_family_id, 'vacation', 'Urlaub',             '#7c4dde', 7),
    (p_family_id, 'waste',    'Müllabfuhr',         '#0f9f9a', 8)
  on conflict (family_id, key) do nothing;

  if not exists (select 1 from public.rooms where family_id = p_family_id) then
    insert into public.rooms (family_id, name, icon, sort) values
      (p_family_id, 'Küche',        'cooking-pot', 1),
      (p_family_id, 'Wohnzimmer',   'sofa',        2),
      (p_family_id, 'Badezimmer',   'bath',        3),
      (p_family_id, 'Schlafzimmer', 'bed-double',  4),
      (p_family_id, 'Kinderzimmer', 'toy-brick',   5),
      (p_family_id, 'Keller',       'warehouse',   6),
      (p_family_id, 'Garage',       'car',         7),
      (p_family_id, 'Garten',       'flower-2',    8);
  end if;
end;
$$;

revoke all on function public.seed_family_defaults(uuid) from public, anon, authenticated;

-- Bestehende Familien nachrüsten
select public.seed_family_defaults(id) from public.families;

-- Neue Familien automatisch ausstatten
create or replace function public.on_family_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_family_defaults(new.id);
  return new;
end;
$$;

create trigger families_seed_defaults
  after insert on public.families
  for each row execute function public.on_family_created();

-- =============================================================================
-- Row Level Security
-- =============================================================================

alter table public.calendar_categories enable row level security;
alter table public.calendar_events enable row level security;
alter table public.calendar_event_members enable row level security;
alter table public.calendar_event_comments enable row level security;
alter table public.rooms enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignments enable row level security;
alter table public.task_completions enable row level security;

-- Kalender: Lesen mit Leserecht, Ändern mit Schreibrecht
create policy calendar_categories_select on public.calendar_categories for select to authenticated
  using (public.has_module_access(family_id, 'calendar', 'read'));
create policy calendar_categories_write on public.calendar_categories for all to authenticated
  using (public.has_module_access(family_id, 'calendar', 'write'))
  with check (public.has_module_access(family_id, 'calendar', 'write'));

create policy calendar_events_select on public.calendar_events for select to authenticated
  using (public.has_module_access(family_id, 'calendar', 'read'));
create policy calendar_events_write on public.calendar_events for all to authenticated
  using (public.has_module_access(family_id, 'calendar', 'write'))
  with check (public.has_module_access(family_id, 'calendar', 'write'));

create policy calendar_event_members_select on public.calendar_event_members for select to authenticated
  using (public.has_module_access(family_id, 'calendar', 'read'));
create policy calendar_event_members_write on public.calendar_event_members for all to authenticated
  using (public.has_module_access(family_id, 'calendar', 'write'))
  with check (public.has_module_access(family_id, 'calendar', 'write'));

-- Kommentare: wer lesen darf, darf auch kommentieren; löschen nur eigene oder mit Schreibrecht
create policy calendar_event_comments_select on public.calendar_event_comments for select to authenticated
  using (public.has_module_access(family_id, 'calendar', 'read'));
create policy calendar_event_comments_insert on public.calendar_event_comments for insert to authenticated
  with check (
    public.has_module_access(family_id, 'calendar', 'read')
    and author_member_id = public.current_member_id(family_id)
  );
create policy calendar_event_comments_delete on public.calendar_event_comments for delete to authenticated
  using (
    author_member_id = public.current_member_id(family_id)
    or public.has_module_access(family_id, 'calendar', 'write')
  );

-- Haushalt
create policy rooms_select on public.rooms for select to authenticated
  using (public.has_module_access(family_id, 'household', 'read'));
create policy rooms_write on public.rooms for all to authenticated
  using (public.has_module_access(family_id, 'household', 'write'))
  with check (public.has_module_access(family_id, 'household', 'write'));

create policy tasks_select on public.tasks for select to authenticated
  using (public.has_module_access(family_id, 'household', 'read'));
create policy tasks_write on public.tasks for all to authenticated
  using (public.has_module_access(family_id, 'household', 'write'))
  with check (public.has_module_access(family_id, 'household', 'write'));

create policy task_assignments_select on public.task_assignments for select to authenticated
  using (public.has_module_access(family_id, 'household', 'read'));
create policy task_assignments_write on public.task_assignments for all to authenticated
  using (public.has_module_access(family_id, 'household', 'write'))
  with check (public.has_module_access(family_id, 'household', 'write'));

create policy task_completions_select on public.task_completions for select to authenticated
  using (public.has_module_access(family_id, 'household', 'read'));
create policy task_completions_write on public.task_completions for all to authenticated
  using (public.has_module_access(family_id, 'household', 'write'))
  with check (public.has_module_access(family_id, 'household', 'write'));

grant execute on function public.complete_task(uuid, date) to authenticated;
grant execute on function public.reopen_task(uuid) to authenticated;
