-- =============================================================================
-- Phase 8: Verbindungen und Benachrichtigungen
-- - Kalender-Abos (z. B. Google Kalender über die geheime iCal-Adresse) –
--   standardmäßig keine, in den Einstellungen einschaltbar
-- - Geheime Links für den Kalender-Feed (Google/Apple/Alexa) und das Wanddisplay;
--   gespeichert wird nur der SHA-256-Hash des Tokens
-- - Push-Mitteilungen (Web Push) mit Einstellungen je Person
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Kalender-Abos
-- -----------------------------------------------------------------------------

create table public.calendar_subscriptions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  -- Geheime Adresse – nur für Personen mit Schreibrecht im Kalender sichtbar
  url text not null check (url ~ '^(https|webcal)://' and char_length(url) <= 1000),
  category_id uuid references public.calendar_categories (id) on delete set null,
  enabled boolean not null default true,
  last_synced_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  last_count int,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index calendar_subscriptions_family_idx on public.calendar_subscriptions (family_id);
create trigger calendar_subscriptions_updated_at before update on public.calendar_subscriptions
  for each row execute function public.set_updated_at();

alter table public.calendar_events
  add column subscription_id uuid references public.calendar_subscriptions (id) on delete cascade;
create index calendar_events_subscription_idx on public.calendar_events (subscription_id) where subscription_id is not null;

create or replace function public.assert_same_family_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.calendar_categories c where c.id = new.category_id and c.family_id = new.family_id) then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;
create trigger calendar_subscriptions_same_family before insert or update on public.calendar_subscriptions
  for each row execute function public.assert_same_family_subscription();

create or replace function public.assert_event_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.subscription_id is not null and not exists (
    select 1 from public.calendar_subscriptions s where s.id = new.subscription_id and s.family_id = new.family_id) then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;
create trigger calendar_events_subscription_family before insert or update of subscription_id on public.calendar_events
  for each row execute function public.assert_event_subscription();

alter table public.calendar_subscriptions enable row level security;
create policy calendar_subscriptions_all on public.calendar_subscriptions for all to authenticated
  using (public.has_module_access(family_id, 'calendar', 'write'))
  with check (public.has_module_access(family_id, 'calendar', 'write'));

-- -----------------------------------------------------------------------------
-- Geheime Links (Kalender-Feed, Wanddisplay)
-- -----------------------------------------------------------------------------

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  kind text not null check (kind in ('calendar_feed', 'display')),
  name text not null check (char_length(trim(name)) between 1 and 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  token_hint text not null check (char_length(token_hint) between 4 and 8),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index share_links_family_idx on public.share_links (family_id, kind);

alter table public.share_links enable row level security;
-- Nur wer Familieneinstellungen ändern darf (Administratoren)
create policy share_links_all on public.share_links for all to authenticated
  using (public.has_module_access(family_id, 'settings', 'write'))
  with check (public.has_module_access(family_id, 'settings', 'write'));

create or replace function public.share_token_hash(p_token text)
returns text
language sql
immutable
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

-- Prüft einen Token (ohne Anmeldung) und liefert die Familie
create or replace function public.share_link_family(p_token text, p_kind text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_family uuid;
  v_used timestamptz;
begin
  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 100 then
    return null;
  end if;
  select l.id, l.family_id, l.last_used_at into v_id, v_family, v_used
    from public.share_links l
   where l.token_hash = public.share_token_hash(p_token) and l.kind = p_kind and l.revoked_at is null;
  if v_id is not null and (v_used is null or v_used < now() - interval '1 hour') then
    update public.share_links set last_used_at = now() where id = v_id;
  end if;
  return v_family;
end;
$$;
revoke all on function public.share_link_family(text, text) from public, anon, authenticated;

-- Termine im Format der App (EventRecord), für Feed und Display
create or replace function public.family_event_records(p_family_id uuid, p_from timestamptz, p_to timestamptz, p_with_details boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title,
    'description', case when p_with_details then e.description end,
    'location', e.location,
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'all_day', e.all_day,
    'category_id', e.category_id, 'color', e.color,
    'recurrence_rule', e.recurrence_rule, 'recurrence_exceptions', e.recurrence_exceptions,
    'recurrence_parent_id', e.recurrence_parent_id, 'recurrence_date', e.recurrence_date,
    'dropoff_member_id', e.dropoff_member_id, 'pickup_member_id', e.pickup_member_id,
    'reminder_minutes', e.reminder_minutes, 'source', e.source, 'subscription_id', e.subscription_id,
    'member_ids', coalesce((select jsonb_agg(m.member_id) from public.calendar_event_members m where m.event_id = e.id), '[]'::jsonb)
  )), '[]'::jsonb)
  from public.calendar_events e
  where e.family_id = p_family_id
    and e.starts_at < p_to
    and ((e.recurrence_rule is null and e.ends_at > p_from)
      or (e.recurrence_rule is not null and (e.recurrence_until is null or e.recurrence_until >= (p_from::date - 31))));
$$;
revoke all on function public.family_event_records(uuid, timestamptz, timestamptz, boolean) from public, anon, authenticated;

-- Daten fürs Wanddisplay: bewusst ohne Finanzen, Dokumente, Kontakte und Notizen
create or replace function public.display_data(p_token text, p_from timestamptz, p_to timestamptz, p_today date)
returns jsonb
language plpgsql
volatile  -- aktualisiert „zuletzt genutzt“ des Links
security definer
set search_path = ''
as $$
declare
  v_family uuid := public.share_link_family(p_token, 'display');
begin
  if v_family is null then
    return null;
  end if;
  return jsonb_build_object(
    'family', (select jsonb_build_object('name', f.name, 'timezone', f.timezone, 'latitude', f.latitude, 'longitude', f.longitude, 'location', f.location_name)
                 from public.families f where f.id = v_family),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name, 'color', m.color, 'birthday', m.birthday, 'role', m.role) order by m.created_at), '[]'::jsonb)
                  from public.family_members m where m.family_id = v_family and m.is_active),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'key', c.key, 'name', c.name, 'color', c.color)), '[]'::jsonb)
                     from public.calendar_categories c where c.family_id = v_family),
    'events', public.family_event_records(v_family, p_from, p_to, false),
    'meals', (select coalesce(jsonb_agg(jsonb_build_object('date', x.date, 'slot', x.slot, 'title', coalesce(x.title, r.title)) order by x.date, x.slot), '[]'::jsonb)
                from public.meal_plan_entries x left join public.recipes r on r.id = x.recipe_id
               where x.family_id = v_family and x.date between p_today and p_today + 1),
    'shopping', (select coalesce(jsonb_agg(s.name order by s.created_at), '[]'::jsonb)
                   from (select name, created_at from public.shopping_items where family_id = v_family and not checked order by created_at limit 40) s),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object(
                  'title', t.title, 'due_date', t.due_date,
                  'member_ids', coalesce((select jsonb_agg(a.member_id) from public.task_assignments a where a.task_id = t.id), '[]'::jsonb)
                ) order by t.due_date), '[]'::jsonb)
                from public.tasks t
               where t.family_id = v_family and t.status = 'open' and t.due_date is not null and t.due_date <= p_today)
  );
end;
$$;
revoke all on function public.display_data(text, timestamptz, timestamptz, date) from public;
grant execute on function public.display_data(text, timestamptz, timestamptz, date) to anon, authenticated;

-- Daten für den Kalender-Feed (iCal): alle Termine ab 90 Tagen zurück
create or replace function public.calendar_feed_data(p_token text)
returns jsonb
language plpgsql
volatile  -- aktualisiert „zuletzt genutzt“ des Links
security definer
set search_path = ''
as $$
declare
  v_family uuid := public.share_link_family(p_token, 'calendar_feed');
begin
  if v_family is null then
    return null;
  end if;
  return jsonb_build_object(
    'family', (select jsonb_build_object('id', f.id, 'name', f.name, 'timezone', f.timezone) from public.families f where f.id = v_family),
    'events', public.family_event_records(v_family, now() - interval '90 days', now() + interval '3 years', true)
  );
end;
$$;
revoke all on function public.calendar_feed_data(text) from public;
grant execute on function public.calendar_feed_data(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Push-Mitteilungen
-- -----------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index push_subscriptions_member_idx on public.push_subscriptions (member_id);

create table public.notification_prefs (
  member_id uuid primary key references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  events boolean not null default true,
  event_lead_minutes int not null default 60 check (event_lead_minutes in (15, 30, 60, 120, 1440)),
  events_only_mine boolean not null default false,
  waste boolean not null default true,
  waste_time time not null default '19:00',
  morning boolean not null default false,
  morning_time time not null default '07:00',
  deadlines boolean not null default true,
  birthdays boolean not null default true,
  shopping boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger notification_prefs_updated_at before update on public.notification_prefs
  for each row execute function public.set_updated_at();

-- Bereits versendete Mitteilungen (gegen Doppelungen); nur der Server schreibt
create table public.notification_log (
  member_id uuid not null references public.family_members (id) on delete cascade,
  key text not null check (char_length(key) <= 200),
  sent_at timestamptz not null default now(),
  primary key (member_id, key)
);
create index notification_log_sent_idx on public.notification_log (sent_at);

create or replace function public.assert_own_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id) then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;
create trigger push_subscriptions_member before insert or update on public.push_subscriptions
  for each row execute function public.assert_own_member();
create trigger notification_prefs_member before insert or update on public.notification_prefs
  for each row execute function public.assert_own_member();

alter table public.push_subscriptions enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.notification_log enable row level security;  -- keine Richtlinien: nur serverseitig

create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid() and member_id = public.current_member_id(family_id))
  with check (user_id = auth.uid() and member_id = public.current_member_id(family_id));

create policy notification_prefs_own on public.notification_prefs for all to authenticated
  using (member_id = public.current_member_id(family_id))
  with check (member_id = public.current_member_id(family_id));
