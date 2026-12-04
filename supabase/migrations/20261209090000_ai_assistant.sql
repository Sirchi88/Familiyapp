-- =============================================================================
-- Phase 7: KI-Assistent
-- - Gespräche sind privat für die Person, die sie führt (auch Eltern lesen keine
--   Gespräche der Kinder mit).
-- - Der Assistent ändert nie selbst Daten: Er legt Vorschläge (ai_actions) an,
--   die erst nach Bestätigung mit den Rechten der Person ausgeführt werden.
-- - Jede Familie hat ein Tageslimit für Anfragen (Kostenschutz).
-- =============================================================================

-- Laut Rückmeldung dürfen alle den Assistenten nutzen (Kinder kindgerecht)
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
        when 'ai' then 'read'
        else 'none'
      end::public.access_level
    when 'caregiver' then
      case p_module
        when 'dashboard' then 'read'
        when 'calendar' then 'read'
        when 'family' then 'read'
        when 'ai' then 'read'
        else 'none'
      end::public.access_level
  end;
$$;

update public.family_role_permissions
   set access = 'read'
 where module = 'ai' and role in ('child', 'caregiver') and access = 'none';

-- Tageslimit je Familie (Anfragen an die KI); Admins können es anpassen
alter table public.families
  add column ai_daily_limit int not null default 60 check (ai_daily_limit between 0 and 1000);

-- -----------------------------------------------------------------------------
-- Gespräche und Nachrichten
-- -----------------------------------------------------------------------------

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  title text not null default 'Neues Gespräch' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_member_idx on public.ai_conversations (member_id, updated_at desc);
create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);
create index ai_messages_family_day_idx on public.ai_messages (family_id, created_at) where role = 'user';

-- Vorschläge, die eine Bestätigung brauchen
create table public.ai_actions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  message_id uuid references public.ai_messages (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  kind text not null check (kind in ('event', 'task', 'shopping', 'meal', 'expense')),
  payload jsonb not null,
  summary text not null check (char_length(summary) between 1 and 400),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'failed')),
  result_message text check (char_length(result_message) <= 400),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index ai_actions_conversation_idx on public.ai_actions (conversation_id, created_at);

-- Zugehörigkeit prüfen: Nachricht/Vorschlag gehört zum Gespräch derselben Familie/Person
create or replace function public.assert_ai_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'ai_conversations' then
    if not exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id) then
      raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
    end if;
  elsif tg_table_name = 'ai_messages' then
    if not exists (select 1 from public.ai_conversations c where c.id = new.conversation_id and c.family_id = new.family_id) then
      raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
    end if;
  else
    if not exists (select 1 from public.ai_conversations c where c.id = new.conversation_id and c.family_id = new.family_id and c.member_id = new.member_id)
       or (new.message_id is not null and not exists (select 1 from public.ai_messages x where x.id = new.message_id and x.conversation_id = new.conversation_id)) then
      raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
    end if;
  end if;
  return new;
end;
$$;
create trigger ai_conversations_consistency before insert or update on public.ai_conversations
  for each row execute function public.assert_ai_consistency();
create trigger ai_messages_consistency before insert or update on public.ai_messages
  for each row execute function public.assert_ai_consistency();
create trigger ai_actions_consistency before insert or update on public.ai_actions
  for each row execute function public.assert_ai_consistency();

-- Anfragen heute (Familie, Zeitzone der Familie) – für das Tageslimit
create or replace function public.ai_requests_today(p_family_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
    from public.ai_messages x
    join public.families f on f.id = x.family_id
   where x.family_id = p_family_id
     and x.role = 'user'
     and public.is_family_member(p_family_id)
     and (x.created_at at time zone f.timezone)::date = (now() at time zone f.timezone)::date;
$$;
grant execute on function public.ai_requests_today(uuid) to authenticated;

-- =============================================================================
-- RLS: nur die eigene Person (und nur mit Modulrecht „ai“)
-- =============================================================================

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_actions enable row level security;

create policy ai_conversations_own on public.ai_conversations for all to authenticated
  using (member_id = public.current_member_id(family_id) and public.has_module_access(family_id, 'ai', 'read'))
  with check (member_id = public.current_member_id(family_id) and public.has_module_access(family_id, 'ai', 'read'));

create policy ai_messages_own on public.ai_messages for all to authenticated
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.member_id = public.current_member_id(c.family_id))
         and public.has_module_access(family_id, 'ai', 'read'))
  with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.member_id = public.current_member_id(c.family_id))
              and public.has_module_access(family_id, 'ai', 'read'));

create policy ai_actions_own on public.ai_actions for all to authenticated
  using (member_id = public.current_member_id(family_id) and public.has_module_access(family_id, 'ai', 'read'))
  with check (member_id = public.current_member_id(family_id) and public.has_module_access(family_id, 'ai', 'read'));
