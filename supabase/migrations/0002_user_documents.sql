-- LockIn — Milestone 1.5: Private User Documents Vault & Storage RLS
-- Bucket: user-documents (private, 10 MB limit, PDF/DOC/DOCX/PNG/JPEG)

-- 1. Storage bucket (idempotent)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-documents',
  'user-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg'
  ]
)
on conflict (id) do update set
  public             = false,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2. Metadata table
create table if not exists public.user_documents (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references public.allowed_users(user_id) on delete cascade,
  category               text not null check (category in ('cv_resume','transcript','sop','lor','english_test','passport_id','other')),
  title                  text not null check (char_length(title) between 1 and 160),
  file_name              text not null check (char_length(file_name) between 1 and 255),
  file_path              text not null unique check (
                           char_length(file_path) between 3 and 512
                           and split_part(file_path, '/', 1) = user_id::text
                         ),
  mime_type              text not null check (mime_type in (
                           'application/pdf',
                           'application/msword',
                           'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                           'image/png',
                           'image/jpeg'
                         )),
  file_size_bytes        integer not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  is_shared_with_partner boolean not null default false,
  notes                  text check (char_length(notes) <= 5000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists user_documents_user_idx on public.user_documents (user_id, created_at desc);

drop trigger if exists user_documents_updated_at on public.user_documents;
create trigger user_documents_updated_at before update on public.user_documents
  for each row execute function public.set_updated_at();

-- 3. RLS on public.user_documents
alter table public.user_documents enable row level security;
revoke all on public.user_documents from anon;

drop policy if exists allowlist_gate on public.user_documents;
create policy allowlist_gate on public.user_documents as restrictive for all to authenticated
  using ((select public.is_allowed_user()))
  with check ((select public.is_allowed_user()));

drop policy if exists docs_select on public.user_documents;
create policy docs_select on public.user_documents for select to authenticated
  using (user_id = (select auth.uid()) or is_shared_with_partner = true);

drop policy if exists docs_owner_ins on public.user_documents;
create policy docs_owner_ins on public.user_documents for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists docs_owner_upd on public.user_documents;
create policy docs_owner_upd on public.user_documents for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists docs_owner_del on public.user_documents;
create policy docs_owner_del on public.user_documents for delete to authenticated
  using (user_id = (select auth.uid()));

-- 4. RLS on storage.objects for bucket 'user-documents'
drop policy if exists user_docs_storage_select on storage.objects;
create policy user_docs_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'user-documents'
    and (select public.is_allowed_user())
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.user_documents ud
        where ud.file_path = storage.objects.name
          and ud.is_shared_with_partner = true
      )
    )
  );

drop policy if exists user_docs_storage_insert on storage.objects;
create policy user_docs_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'user-documents'
    and (select public.is_allowed_user())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists user_docs_storage_update on storage.objects;
create policy user_docs_storage_update on storage.objects for update to authenticated
  using (
    bucket_id = 'user-documents'
    and (select public.is_allowed_user())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'user-documents'
    and (select public.is_allowed_user())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists user_docs_storage_delete on storage.objects;
create policy user_docs_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'user-documents'
    and (select public.is_allowed_user())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
