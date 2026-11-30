-- SAVE AU 007: private receipts bucket (path: {user_id}/{receipt_id}/{file})

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760,
  array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

create policy "Users upload own receipt files" on storage.objects for insert
to authenticated
with check (bucket_id = 'receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users read own receipt files" on storage.objects for select
to authenticated
using (bucket_id = 'receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete own receipt files" on storage.objects for delete
to authenticated
using (bucket_id = 'receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Household members viewing another member's receipt image must go through an
-- Edge Function that checks membership and issues a short-lived signed URL.
