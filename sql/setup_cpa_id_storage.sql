-- CPA PRC ID image storage
-- Apply this in the Supabase SQL Editor. The app does not apply it automatically.

alter table public.regd
  add column if not exists cpa_id_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cpa',
  'cpa',
  true,
  20971520,
  array['image/jpeg', 'image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'CPA IDs are publicly readable'
  ) then
    create policy "CPA IDs are publicly readable"
    on storage.objects for select
    using (bucket_id = 'cpa');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'CPA IDs can be uploaded'
  ) then
    create policy "CPA IDs can be uploaded"
    on storage.objects for insert
    with check (bucket_id = 'cpa');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'CPA IDs can be updated'
  ) then
    create policy "CPA IDs can be updated"
    on storage.objects for update
    using (bucket_id = 'cpa')
    with check (bucket_id = 'cpa');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'CPA IDs can be deleted'
  ) then
    create policy "CPA IDs can be deleted"
    on storage.objects for delete
    using (bucket_id = 'cpa');
  end if;
end $$;
