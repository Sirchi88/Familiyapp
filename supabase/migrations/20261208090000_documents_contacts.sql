-- =============================================================================
-- Phase 6: Dokumente (Verträge, Impfpässe, Rechnungen …) mit Fälligkeiten
-- und Erinnerungen, wichtige Kontakte.
-- Dateien liegen in einem privaten Storage-Bucket und werden nur über
-- kurzlebige, signierte Links ausgeliefert.
-- =============================================================================

-- Betreuungspersonen sehen nur ausdrücklich freigegebene Einträge
create or replace function public.is_family_caregiver(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members m
     where m.family_id = p_family_id and m.user_id = auth.uid() and m.is_active and m.role = 'caregiver');
$$;
grant execute on function public.is_family_caregiver(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Dokumente
-- -----------------------------------------------------------------------------

create or replace function public.is_document_kind(p text)
returns boolean
language sql
immutable
as $$
  select p in ('contract', 'invoice', 'vaccination', 'insurance', 'medical', 'identity', 'school', 'warranty', 'other');
$$;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  kind text not null default 'other' check (public.is_document_kind(kind)),
  member_id uuid references public.family_members (id) on delete set null,   -- z. B. Impfpass von Mia
  issuer text check (char_length(issuer) <= 120),                            -- Aussteller / Anbieter
  document_date date,
  due_date date,                                                              -- zahlbar bis / nächste Impfung / läuft ab
  due_note text check (char_length(due_note) <= 140),
  amount numeric(12, 2) check (amount is null or (amount > 0 and amount < 10000000)),
  paid boolean not null default false,
  recurring_id uuid references public.recurring_payments (id) on delete set null,
  transaction_id uuid references public.transactions (id) on delete set null,
  notes text check (char_length(notes) <= 4000),
  share_with_caregivers boolean not null default false,
  file_path text check (char_length(file_path) <= 400),
  file_name text check (char_length(file_name) <= 200),
  file_type text check (char_length(file_type) <= 100),
  file_size int check (file_size is null or (file_size > 0 and file_size <= 20971520)),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Datei muss im Ordner der eigenen Familie liegen
  constraint documents_file_in_family check (file_path is null or file_path like family_id::text || '/%'),
  constraint documents_file_complete check ((file_path is null) = (file_name is null))
);
create index documents_family_idx on public.documents (family_id, created_at desc);
create index documents_due_idx on public.documents (family_id, due_date) where due_date is not null;
create unique index documents_file_unique on public.documents (file_path) where file_path is not null;
create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Kontakte
-- -----------------------------------------------------------------------------

create or replace function public.is_contact_kind(p text)
returns boolean
language sql
immutable
as $$
  select p in ('doctor', 'childcare', 'family', 'emergency', 'babysitter', 'trades', 'authority', 'other');
$$;

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  kind text not null default 'other' check (public.is_contact_kind(kind)),
  role_note text check (char_length(role_note) <= 120),        -- z. B. „Kinderarzt von Mia“, „Gruppe Sonnenschein“
  phone text check (phone is null or phone ~ '^[0-9+()/ .-]{3,40}$'),
  mobile text check (mobile is null or mobile ~ '^[0-9+()/ .-]{3,40}$'),
  email text check (email is null or (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200)),
  address text check (char_length(address) <= 200),
  website text check (website is null or (website ~ '^https?://' and char_length(website) <= 500)),
  notes text check (char_length(notes) <= 2000),
  member_id uuid references public.family_members (id) on delete set null,
  favorite boolean not null default false,
  share_with_caregivers boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contacts_family_idx on public.contacts (family_id, name);
create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Verknüpfungen nur innerhalb derselben Familie
-- -----------------------------------------------------------------------------

create or replace function public.assert_same_family_documents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  v_ok := new.member_id is null or exists (select 1 from public.family_members m where m.id = new.member_id and m.family_id = new.family_id);
  if v_ok and tg_table_name = 'documents' then
    v_ok := (new.recurring_id is null or exists (select 1 from public.recurring_payments r where r.id = new.recurring_id and r.family_id = new.family_id))
      and (new.transaction_id is null or exists (select 1 from public.transactions t where t.id = new.transaction_id and t.family_id = new.family_id));
  end if;
  if not v_ok then
    raise exception 'Verknüpfter Datensatz gehört nicht zu dieser Familie';
  end if;
  return new;
end;
$$;
create trigger documents_same_family before insert or update on public.documents
  for each row execute function public.assert_same_family_documents();
create trigger contacts_same_family before insert or update on public.contacts
  for each row execute function public.assert_same_family_documents();

-- =============================================================================
-- Row Level Security
-- Dokumente: Modul „documents“ (Kinder/Betreuung standardmäßig ohne Zugriff),
--            Betreuung zusätzlich lesend für ausdrücklich freigegebene Dokumente.
-- Kontakte:  lesen mit Modul „family“ – Betreuung nur freigegebene Kontakte;
--            ändern nur mit Schreibrecht für „family“.
-- =============================================================================

alter table public.documents enable row level security;
alter table public.contacts enable row level security;

create policy documents_select on public.documents for select to authenticated
  using (
    public.has_module_access(family_id, 'documents', 'read')
    or (share_with_caregivers and public.is_family_caregiver(family_id))
  );
create policy documents_insert on public.documents for insert to authenticated
  with check (public.has_module_access(family_id, 'documents', 'write'));
create policy documents_update on public.documents for update to authenticated
  using (public.has_module_access(family_id, 'documents', 'write'))
  with check (public.has_module_access(family_id, 'documents', 'write'));
create policy documents_delete on public.documents for delete to authenticated
  using (public.has_module_access(family_id, 'documents', 'write'));

create policy contacts_select on public.contacts for select to authenticated
  using (
    public.has_module_access(family_id, 'family', 'read')
    and (share_with_caregivers or not public.is_family_caregiver(family_id))
  );
create policy contacts_insert on public.contacts for insert to authenticated
  with check (public.has_module_access(family_id, 'family', 'write'));
create policy contacts_update on public.contacts for update to authenticated
  using (public.has_module_access(family_id, 'family', 'write'))
  with check (public.has_module_access(family_id, 'family', 'write'));
create policy contacts_delete on public.contacts for delete to authenticated
  using (public.has_module_access(family_id, 'family', 'write'));

-- =============================================================================
-- Storage: privater Bucket, Pfad „<family_id>/<uuid>/<dateiname>“
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_family_id(p_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy documents_objects_select on storage.objects for select to authenticated
  using (
    bucket_id = 'documents' and (
      public.has_module_access(public.storage_family_id(name), 'documents', 'read')
      or exists (
        select 1 from public.documents d
         where d.file_path = storage.objects.name and d.share_with_caregivers and public.is_family_caregiver(d.family_id))
    )
  );
create policy documents_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.has_module_access(public.storage_family_id(name), 'documents', 'write'));
create policy documents_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.has_module_access(public.storage_family_id(name), 'documents', 'write'));
