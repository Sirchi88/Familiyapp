-- =============================================================================
-- FAMILY HUB – Phase 4: Finanzen, Budgets, Fixkosten & Verträge, Sparziele
--
-- Keine Bankanbindung: Buchungen werden manuell erfasst oder optional aus einer
-- CSV-Datei des Online-Bankings importiert. Beträge sind immer positiv, die
-- Richtung steht in `kind`.
-- =============================================================================

create type public.money_kind as enum ('expense', 'income');
create type public.payment_interval as enum ('monthly', 'quarterly', 'halfyearly', 'yearly');

-- -----------------------------------------------------------------------------
-- Kategorien
-- -----------------------------------------------------------------------------

create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  key text,
  name text not null check (char_length(trim(name)) between 1 and 40),
  kind public.money_kind not null default 'expense',
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (family_id, key)
);
create unique index finance_categories_name_idx on public.finance_categories (family_id, kind, lower(trim(name)));

-- -----------------------------------------------------------------------------
-- Fixkosten & Verträge (Miete, Strom, Versicherungen, Abos …)
-- -----------------------------------------------------------------------------

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  provider text check (char_length(provider) <= 80),
  kind public.money_kind not null default 'expense',
  amount numeric(12, 2) not null check (amount > 0 and amount < 10000000),
  category_id uuid references public.finance_categories (id) on delete set null,
  interval public.payment_interval not null default 'monthly',
  next_due date not null,
  contract_end date,
  notice_days int check (notice_days between 0 and 730),
  active boolean not null default true,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recurring_payments_family_idx on public.recurring_payments (family_id, active, next_due);
create trigger recurring_payments_updated_at before update on public.recurring_payments
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Buchungen
-- -----------------------------------------------------------------------------

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  date date not null,
  kind public.money_kind not null default 'expense',
  amount numeric(12, 2) not null check (amount > 0 and amount < 10000000),
  category_id uuid references public.finance_categories (id) on delete set null,
  description text not null check (char_length(trim(description)) between 1 and 200),
  counterparty text check (char_length(counterparty) <= 120),
  member_id uuid references public.family_members (id) on delete set null,
  store_id uuid references public.stores (id) on delete set null,
  recurring_id uuid references public.recurring_payments (id) on delete set null,
  source text not null default 'manual' check (source in ('manual', 'csv', 'recurring', 'shopping')),
  import_hash text check (char_length(import_hash) <= 64),
  notes text check (char_length(notes) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_family_date_idx on public.transactions (family_id, date desc);
create index transactions_category_idx on public.transactions (family_id, category_id, date);
create unique index transactions_import_idx on public.transactions (family_id, import_hash) where import_hash is not null;
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Monatsbudgets je Kategorie (z. B. Lebensmittel)
-- -----------------------------------------------------------------------------

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  category_id uuid not null references public.finance_categories (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0 and amount < 10000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, category_id)
);
create trigger budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Sparziele
-- -----------------------------------------------------------------------------

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  target_amount numeric(12, 2) not null check (target_amount > 0 and target_amount < 10000000),
  saved_amount numeric(12, 2) not null default 0 check (saved_amount >= 0 and saved_amount < 10000000),
  target_date date,
  color text not null default '#16a34a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger savings_goals_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Verknüpfungen nur innerhalb derselben Familie
-- -----------------------------------------------------------------------------

create or replace function public.assert_same_family_finance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := true;
begin
  if tg_table_name in ('transactions', 'recurring_payments', 'budgets') then
    v_ok := new.category_id is null or exists (
      select 1 from public.finance_categories c where c.id = new.category_id and c.family_id = new.family_id);
  end if;
  if v_ok and tg_table_name = 'transactions' then
    v_ok := (new.member_id is null or exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id))
      and (new.store_id is null or exists (select 1 from public.stores s where s.id = new.store_id and s.family_id = new.family_id))
      and (new.recurring_id is null or exists (select 1 from public.recurring_payments r where r.id = new.recurring_id and r.family_id = new.family_id));
  end if;
  if not v_ok then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;

create trigger transactions_same_family before insert or update on public.transactions
  for each row execute function public.assert_same_family_finance();
create trigger recurring_payments_same_family before insert or update on public.recurring_payments
  for each row execute function public.assert_same_family_finance();
create trigger budgets_same_family before insert or update on public.budgets
  for each row execute function public.assert_same_family_finance();

-- -----------------------------------------------------------------------------
-- Fällige Fixkosten buchen: legt je fälligem Termin eine Buchung an und
-- rückt next_due weiter. Nur bis zum angegebenen Tag (Standard heute).
-- -----------------------------------------------------------------------------

create or replace function public.book_recurring(p_family_id uuid, p_until date default current_date)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.recurring_payments;
  v_count int := 0;
  v_step interval;
  v_guard int;
begin
  if not public.has_module_access(p_family_id, 'finance', 'write') then
    raise exception 'Dafür fehlt dir die Berechtigung';
  end if;

  for r in
    select * from public.recurring_payments
     where family_id = p_family_id and active and next_due <= p_until
     for update
  loop
    v_step := case r.interval
      when 'monthly' then interval '1 month'
      when 'quarterly' then interval '3 months'
      when 'halfyearly' then interval '6 months'
      else interval '1 year' end;
    v_guard := 0;
    while r.next_due <= p_until and v_guard < 60 loop
      insert into public.transactions (family_id, date, kind, amount, category_id, description, counterparty, recurring_id, source, import_hash, created_by)
      values (p_family_id, r.next_due, r.kind, r.amount, r.category_id, r.name, r.provider, r.id, 'recurring',
              'rec:' || r.id || ':' || r.next_due, auth.uid())
      on conflict (family_id, import_hash) where import_hash is not null do nothing;
      if found then
        v_count := v_count + 1;
      end if;
      r.next_due := (r.next_due + v_step)::date;
      v_guard := v_guard + 1;
    end loop;
    update public.recurring_payments set next_due = r.next_due where id = r.id;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.book_recurring(uuid, date) to authenticated;

-- -----------------------------------------------------------------------------
-- Standardkategorien (frei änderbar)
-- -----------------------------------------------------------------------------

create or replace function public.seed_finance_defaults(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.finance_categories (family_id, key, name, kind, color, sort) values
    (p_family_id, 'groceries',  'Lebensmittel',          'expense', '#ea7a1c', 1),
    (p_family_id, 'drugstore',  'Drogerie & Haushalt',   'expense', '#0f9f9a', 2),
    (p_family_id, 'housing',    'Wohnen & Nebenkosten',  'expense', '#475569', 3),
    (p_family_id, 'energy',     'Strom, Gas & Wasser',   'expense', '#d4a017', 4),
    (p_family_id, 'mobility',   'Auto & Mobilität',      'expense', '#2f6fed', 5),
    (p_family_id, 'insurance',  'Versicherungen',        'expense', '#64748b', 6),
    (p_family_id, 'kids',       'Kinder',                'expense', '#e0457b', 7),
    (p_family_id, 'health',     'Gesundheit',            'expense', '#dc2626', 8),
    (p_family_id, 'leisure',    'Freizeit & Ausflüge',   'expense', '#16a34a', 9),
    (p_family_id, 'clothing',   'Kleidung',              'expense', '#7c4dde', 10),
    (p_family_id, 'subscriptions', 'Abos & Medien',      'expense', '#8b5cf6', 11),
    (p_family_id, 'gifts',      'Geschenke',             'expense', '#f59342', 12),
    (p_family_id, 'vacation',   'Urlaub',                'expense', '#0891b2', 13),
    (p_family_id, 'other',      'Sonstiges',             'expense', '#94a3b8', 99),
    (p_family_id, 'salary',     'Gehalt',                'income',  '#16a34a', 1),
    (p_family_id, 'child_benefit', 'Kindergeld',         'income',  '#e0457b', 2),
    (p_family_id, 'other_income', 'Sonstige Einnahmen',  'income',  '#94a3b8', 99)
  on conflict (family_id, key) do nothing;
end;
$$;
revoke all on function public.seed_finance_defaults(uuid) from public, anon, authenticated;

select public.seed_finance_defaults(id) from public.families;

create or replace function public.on_family_created_finance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_finance_defaults(new.id);
  return new;
end;
$$;
create trigger families_seed_finance after insert on public.families
  for each row execute function public.on_family_created_finance();

-- =============================================================================
-- Row Level Security – alles über das Modul „finance“ (Kinder standardmäßig ohne Zugriff)
-- =============================================================================

alter table public.finance_categories enable row level security;
alter table public.recurring_payments enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;

create policy finance_categories_select on public.finance_categories for select to authenticated
  using (public.has_module_access(family_id, 'finance', 'read'));
create policy finance_categories_write on public.finance_categories for all to authenticated
  using (public.has_module_access(family_id, 'finance', 'write'))
  with check (public.has_module_access(family_id, 'finance', 'write'));

create policy recurring_payments_select on public.recurring_payments for select to authenticated
  using (public.has_module_access(family_id, 'finance', 'read'));
create policy recurring_payments_write on public.recurring_payments for all to authenticated
  using (public.has_module_access(family_id, 'finance', 'write'))
  with check (public.has_module_access(family_id, 'finance', 'write'));

create policy transactions_select on public.transactions for select to authenticated
  using (public.has_module_access(family_id, 'finance', 'read'));
create policy transactions_write on public.transactions for all to authenticated
  using (public.has_module_access(family_id, 'finance', 'write'))
  with check (public.has_module_access(family_id, 'finance', 'write'));

create policy budgets_select on public.budgets for select to authenticated
  using (public.has_module_access(family_id, 'finance', 'read'));
create policy budgets_write on public.budgets for all to authenticated
  using (public.has_module_access(family_id, 'finance', 'write'))
  with check (public.has_module_access(family_id, 'finance', 'write'));

create policy savings_goals_select on public.savings_goals for select to authenticated
  using (public.has_module_access(family_id, 'finance', 'read'));
create policy savings_goals_write on public.savings_goals for all to authenticated
  using (public.has_module_access(family_id, 'finance', 'write'))
  with check (public.has_module_access(family_id, 'finance', 'write'));
