-- =============================================================================
-- FAMILY HUB – Phase 1: Kern-Datenmodell
-- Profile, Familien, Mitglieder, Rollen & Berechtigungen, Einladungen,
-- Dashboard-Layouts. Alle Tabellen sind per Row Level Security geschützt.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.family_role as enum ('admin', 'parent', 'child', 'caregiver');

-- Reihenfolge ist relevant: none < read < write (Vergleich per Enum-Ordnung)
create type public.access_level as enum ('none', 'read', 'write');

create type public.app_module as enum (
  'dashboard',
  'calendar',
  'meals',
  'shopping',
  'household',
  'finance',
  'trips',
  'family',
  'documents',
  'ai',
  'settings'
);

-- -----------------------------------------------------------------------------
-- Hilfsfunktion: updated_at pflegen
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profile (1:1 zu auth.users)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  active_family_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Profil automatisch beim Registrieren anlegen
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Familien
-- -----------------------------------------------------------------------------

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  timezone text not null default 'Europe/Berlin',
  locale text not null default 'de-DE',
  location_name text check (char_length(location_name) <= 120),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint families_location_complete check (
    (latitude is null and longitude is null) or (latitude is not null and longitude is not null)
  )
);

create trigger families_updated_at
  before update on public.families
  for each row execute function public.set_updated_at();

alter table public.profiles
  add constraint profiles_active_family_fk
  foreign key (active_family_id) references public.families (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Familienmitglieder
-- Ein Mitglied kann ein Nutzerkonto haben (user_id) oder nicht (z. B. Kleinkind).
-- -----------------------------------------------------------------------------

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  role public.family_role not null default 'parent',
  color text not null default '#3b82f6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  birthday date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint family_members_user_unique unique (family_id, user_id)
);

create index family_members_user_idx on public.family_members (user_id) where user_id is not null;
create index family_members_family_idx on public.family_members (family_id);

create trigger family_members_updated_at
  before update on public.family_members
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Rollen-Berechtigungen (pro Familie konfigurierbar) & individuelle Ausnahmen
-- -----------------------------------------------------------------------------

create table public.family_role_permissions (
  family_id uuid not null references public.families (id) on delete cascade,
  role public.family_role not null,
  module public.app_module not null,
  access public.access_level not null,
  primary key (family_id, role, module)
);

create table public.member_permission_overrides (
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  module public.app_module not null,
  access public.access_level not null,
  primary key (member_id, module)
);

create index member_permission_overrides_family_idx on public.member_permission_overrides (family_id);

-- Standard-Berechtigungsmatrix (wird beim Anlegen einer Familie kopiert)
create or replace function public.default_access(p_role public.family_role, p_module public.app_module)
returns public.access_level
language sql
immutable
as $$
  select case p_role
    when 'admin' then 'write'::public.access_level
    when 'parent' then
      case p_module when 'settings' then 'read' else 'write' end::public.access_level
    when 'child' then
      case p_module
        when 'dashboard' then 'read'
        when 'calendar' then 'read'
        when 'meals' then 'read'
        when 'shopping' then 'write'
        when 'household' then 'write'
        when 'trips' then 'read'
        when 'family' then 'read'
        else 'none'
      end::public.access_level
    when 'caregiver' then
      case p_module
        when 'dashboard' then 'read'
        when 'calendar' then 'read'
        when 'family' then 'read'
        else 'none'
      end::public.access_level
  end;
$$;

-- -----------------------------------------------------------------------------
-- Zugriffs-Hilfsfunktionen (security definer, damit RLS nicht rekursiv greift)
-- -----------------------------------------------------------------------------

create or replace function public.current_member_id(p_family_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.family_members m
  where m.family_id = p_family_id
    and m.user_id = auth.uid()
    and m.is_active
  limit 1;
$$;

create or replace function public.is_family_member(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = p_family_id and m.user_id = auth.uid() and m.is_active
  );
$$;

create or replace function public.family_role_of_current_user(p_family_id uuid)
returns public.family_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.family_members m
  where m.family_id = p_family_id and m.user_id = auth.uid() and m.is_active
  limit 1;
$$;

create or replace function public.is_family_admin(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.family_role_of_current_user(p_family_id) = 'admin', false);
$$;

-- Effektive Berechtigung: individuelle Ausnahme > Familien-Rollenmatrix > Standard
create or replace function public.module_access(p_family_id uuid, p_module public.app_module)
returns public.access_level
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select m.id, m.role
    from public.family_members m
    where m.family_id = p_family_id and m.user_id = auth.uid() and m.is_active
    limit 1
  )
  select case
    when not exists (select 1 from me) then 'none'::public.access_level
    -- Administratoren haben immer vollen Zugriff (kein Aussperren möglich)
    when (select role from me) = 'admin' then 'write'::public.access_level
    else coalesce(
      (select o.access from public.member_permission_overrides o
        where o.member_id = (select id from me) and o.module = p_module),
      (select rp.access from public.family_role_permissions rp
        where rp.family_id = p_family_id and rp.role = (select role from me) and rp.module = p_module),
      public.default_access((select role from me), p_module)
    )
  end;
$$;

create or replace function public.has_module_access(
  p_family_id uuid,
  p_module public.app_module,
  p_min public.access_level
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.module_access(p_family_id, p_module) >= p_min;
$$;

-- Alle effektiven Berechtigungen des aktuellen Nutzers für eine Familie
create or replace function public.my_permissions(p_family_id uuid)
returns table (module public.app_module, access public.access_level)
language sql
stable
security definer
set search_path = ''
as $$
  select mod, public.module_access(p_family_id, mod)
  from unnest(enum_range(null::public.app_module)) as mod;
$$;

-- -----------------------------------------------------------------------------
-- Einladungen
-- -----------------------------------------------------------------------------

create table public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  code text not null unique default upper(encode(extensions.gen_random_bytes(5), 'hex')),
  role public.family_role not null default 'parent',
  -- optional: Einladung übernimmt ein bestehendes Mitglied ohne Konto
  member_id uuid references public.family_members (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index family_invitations_family_idx on public.family_invitations (family_id);

-- -----------------------------------------------------------------------------
-- Dashboard-Layouts (pro Nutzer und Familie)
-- -----------------------------------------------------------------------------

create table public.dashboard_layouts (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- [{ "id": "weather", "visible": true }, ...] – Reihenfolge = Array-Reihenfolge
  tiles jsonb not null default '[]'::jsonb check (jsonb_typeof(tiles) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

create trigger dashboard_layouts_updated_at
  before update on public.dashboard_layouts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Schutzregeln für Mitglieder
-- -----------------------------------------------------------------------------

-- Nur Administratoren dürfen Rollen vergeben oder Konten verknüpfen;
-- der letzte Administrator kann nicht entfernt oder herabgestuft werden.
create or replace function public.guard_family_member_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admins int;
begin
  -- Interne Aufrufe (z. B. create_family / accept_invitation) setzen dieses Flag
  if current_setting('family_hub.internal', true) = 'on' then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    if new.user_id is not null then
      raise exception 'Konten können nur über Einladungen verknüpft werden';
    end if;
    if new.role = 'admin' and not public.is_family_admin(new.family_id) then
      raise exception 'Nur Administratoren dürfen Administratoren anlegen';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.family_id <> old.family_id then
      raise exception 'Mitglieder können nicht in andere Familien verschoben werden';
    end if;
    if new.user_id is distinct from old.user_id then
      raise exception 'Kontoverknüpfungen können nicht direkt geändert werden';
    end if;
    if new.role <> old.role and not public.is_family_admin(new.family_id) then
      raise exception 'Nur Administratoren dürfen Rollen ändern';
    end if;
    if old.role = 'admin' and old.user_id is distinct from auth.uid()
       and not public.is_family_admin(new.family_id) then
      raise exception 'Nur Administratoren dürfen Administratoren bearbeiten';
    end if;
    if old.role = 'admin' and old.is_active and (new.role <> 'admin' or not new.is_active) then
      select count(*) into v_admins from public.family_members
        where family_id = old.family_id and role = 'admin' and is_active;
      if v_admins <= 1 then
        raise exception 'Die Familie benötigt mindestens einen Administrator';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'admin' and old.is_active then
      select count(*) into v_admins from public.family_members
        where family_id = old.family_id and role = 'admin' and is_active;
      if v_admins <= 1 then
        raise exception 'Die Familie benötigt mindestens einen Administrator';
      end if;
    end if;
    if old.user_id is not null and old.role = 'admin' and not public.is_family_admin(old.family_id) then
      raise exception 'Nur Administratoren dürfen Administratoren entfernen';
    end if;
    return old;
  end if;

  return null;
end;
$$;

create trigger family_members_guard
  before insert or update or delete on public.family_members
  for each row execute function public.guard_family_member_changes();

-- -----------------------------------------------------------------------------
-- RPC: Familie anlegen
-- -----------------------------------------------------------------------------

create or replace function public.create_family(
  p_name text,
  p_display_name text,
  p_color text default '#3b82f6'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_family_id uuid;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  if char_length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'Bitte einen Familiennamen angeben';
  end if;

  perform set_config('family_hub.internal', 'on', true);

  insert into public.families (name, created_by)
  values (trim(p_name), v_uid)
  returning id into v_family_id;

  insert into public.family_members (family_id, user_id, display_name, role, color)
  values (v_family_id, v_uid, trim(p_display_name), 'admin', coalesce(p_color, '#3b82f6'));

  insert into public.family_role_permissions (family_id, role, module, access)
  select v_family_id, r, m, public.default_access(r, m)
  from unnest(enum_range(null::public.family_role)) r
  cross join unnest(enum_range(null::public.app_module)) m;

  update public.profiles
    set active_family_id = v_family_id,
        display_name = case when display_name = '' then trim(p_display_name) else display_name end
    where id = v_uid;

  perform set_config('family_hub.internal', 'off', true);
  return v_family_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: Einladung annehmen
-- -----------------------------------------------------------------------------

create or replace function public.accept_invitation(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.family_invitations;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;

  select * into v_inv from public.family_invitations
    where code = upper(trim(p_code))
    for update;

  if not found then
    raise exception 'Einladungscode ungültig';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'Diese Einladung wurde bereits verwendet';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'Diese Einladung ist abgelaufen';
  end if;
  if exists (select 1 from public.family_members
             where family_id = v_inv.family_id and user_id = v_uid) then
    raise exception 'Du bist bereits Mitglied dieser Familie';
  end if;

  perform set_config('family_hub.internal', 'on', true);

  if v_inv.member_id is not null then
    update public.family_members
      set user_id = v_uid, role = v_inv.role, is_active = true
      where id = v_inv.member_id and family_id = v_inv.family_id and user_id is null;
    if not found then
      raise exception 'Das verknüpfte Familienmitglied ist nicht mehr verfügbar';
    end if;
  else
    insert into public.family_members (family_id, user_id, display_name, role)
    values (
      v_inv.family_id,
      v_uid,
      coalesce(nullif(trim(p_display_name), ''), 'Neues Mitglied'),
      v_inv.role
    );
  end if;

  update public.family_invitations
    set accepted_by = v_uid, accepted_at = now()
    where id = v_inv.id;

  update public.profiles set active_family_id = v_inv.family_id where id = v_uid;

  perform set_config('family_hub.internal', 'off', true);
  return v_inv.family_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: Familie verlassen
-- -----------------------------------------------------------------------------

create or replace function public.leave_family(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- Admin-Schutz greift weiterhin über den Trigger (letzter Admin kann nicht gehen)
  delete from public.family_members where family_id = p_family_id and user_id = v_uid;
  update public.profiles set active_family_id = null
    where id = v_uid and active_family_id = p_family_id;
end;
$$;

-- =============================================================================
-- Row Level Security
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.family_role_permissions enable row level security;
alter table public.member_permission_overrides enable row level security;
alter table public.family_invitations enable row level security;
alter table public.dashboard_layouts enable row level security;

-- profiles: eigenes Profil + Profile von Personen aus gemeinsamen Familien
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.family_members a
      join public.family_members b on a.family_id = b.family_id
      where a.user_id = auth.uid() and a.is_active and b.user_id = profiles.id
    )
  );

create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and (active_family_id is null or public.is_family_member(active_family_id))
  );

-- families
create policy families_select on public.families for select to authenticated
  using (public.is_family_member(id));

create policy families_update on public.families for update to authenticated
  using (public.has_module_access(id, 'settings', 'write'))
  with check (public.has_module_access(id, 'settings', 'write'));

create policy families_delete on public.families for delete to authenticated
  using (public.is_family_admin(id));

-- family_members
create policy family_members_select on public.family_members for select to authenticated
  using (public.is_family_member(family_id));

create policy family_members_insert on public.family_members for insert to authenticated
  with check (public.has_module_access(family_id, 'family', 'write'));

create policy family_members_update on public.family_members for update to authenticated
  using (public.has_module_access(family_id, 'family', 'write') or user_id = auth.uid())
  with check (public.has_module_access(family_id, 'family', 'write') or user_id = auth.uid());

create policy family_members_delete on public.family_members for delete to authenticated
  using (public.has_module_access(family_id, 'family', 'write'));

-- family_role_permissions
create policy role_permissions_select on public.family_role_permissions for select to authenticated
  using (public.is_family_member(family_id));

create policy role_permissions_write on public.family_role_permissions for all to authenticated
  using (public.is_family_admin(family_id))
  with check (public.is_family_admin(family_id));

-- member_permission_overrides
create policy overrides_select on public.member_permission_overrides for select to authenticated
  using (
    public.is_family_admin(family_id)
    or member_id = public.current_member_id(family_id)
  );

create policy overrides_write on public.member_permission_overrides for all to authenticated
  using (public.is_family_admin(family_id))
  with check (
    public.is_family_admin(family_id)
    and exists (select 1 from public.family_members m
                where m.id = member_id and m.family_id = member_permission_overrides.family_id)
  );

-- family_invitations: nur wer Familienmitglieder verwalten darf
create policy invitations_select on public.family_invitations for select to authenticated
  using (public.has_module_access(family_id, 'family', 'write'));

create policy invitations_insert on public.family_invitations for insert to authenticated
  with check (
    public.has_module_access(family_id, 'family', 'write')
    and created_by = auth.uid()
    and accepted_at is null
    and accepted_by is null
    -- Admin-Einladungen nur durch Administratoren
    and (role <> 'admin' or public.is_family_admin(family_id))
    and (member_id is null or exists (
      select 1 from public.family_members m
      where m.id = member_id and m.family_id = family_invitations.family_id and m.user_id is null
    ))
  );

create policy invitations_delete on public.family_invitations for delete to authenticated
  using (public.has_module_access(family_id, 'family', 'write'));

-- dashboard_layouts: ausschließlich eigene Layouts
create policy dashboard_layouts_all on public.dashboard_layouts for all to authenticated
  using (user_id = auth.uid() and public.is_family_member(family_id))
  with check (user_id = auth.uid() and public.is_family_member(family_id));

-- =============================================================================
-- Rechte
-- =============================================================================

revoke all on function public.create_family(text, text, text) from public, anon;
revoke all on function public.accept_invitation(text, text) from public, anon;
revoke all on function public.leave_family(uuid) from public, anon;
grant execute on function public.create_family(text, text, text) to authenticated;
grant execute on function public.accept_invitation(text, text) to authenticated;
grant execute on function public.leave_family(uuid) to authenticated;
grant execute on function public.my_permissions(uuid) to authenticated;
