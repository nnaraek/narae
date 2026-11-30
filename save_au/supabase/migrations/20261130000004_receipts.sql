-- SAVE AU 004: upload batches, receipts, receipt items, RLS

create table public.upload_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  total_files integer not null default 0,
  completed_files integer not null default 0,
  failed_files integer not null default 0,
  status text not null default 'pending'
    check (status in ('pending','processing','completed','partially_failed','failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index upload_batches_user_idx on public.upload_batches(user_id, created_at desc);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  batch_id uuid references public.upload_batches(id) on delete set null,
  merchant_id uuid references public.merchants(id),
  receipt_number text,
  receipt_date date,
  subtotal numeric(12,2),
  gst numeric(12,2),
  total numeric(12,2),
  currency_code text not null default 'AUD',
  image_path text,
  image_hash text,
  ocr_status text not null default 'pending'
    check (ocr_status in ('pending','processing','completed','needs_review','failed')),
  confidence_score numeric(5,4),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','confirmed','rejected')),
  source_type text not null default 'user_receipt',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total is null or total >= 0),
  check (subtotal is null or subtotal >= 0),
  check (gst is null or gst >= 0),
  check (confidence_score is null or confidence_score between 0 and 1)
);

-- Blocks the same uploader re-uploading the same file.
create unique index receipts_user_image_hash_unique
on public.receipts(user_id, image_hash) where image_hash is not null;
create index receipts_user_date_idx on public.receipts(user_id, receipt_date desc);
create index receipts_household_date_idx on public.receipts(household_id, receipt_date desc);
create index receipts_merchant_idx on public.receipts(merchant_id);
create index receipts_batch_idx on public.receipts(batch_id);
create trigger receipts_updated_at before update on public.receipts
for each row execute function public.set_updated_at();

-- line_total is the gross line amount (before discount_amount).
-- Net spend of a line = line_total - discount_amount.
create table public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  product_id uuid references public.products(id),
  category_id uuid references public.categories(id),
  item_name_raw text not null,
  item_name_normalized text,
  quantity numeric(12,3) not null default 1,
  unit_price numeric(12,3),
  discount_amount numeric(12,2) not null default 0,
  line_total numeric(12,2) not null,
  size_value numeric(12,3),
  size_unit text,
  confidence_score numeric(5,4),
  is_user_confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  check (quantity > 0),
  check (line_total >= 0),
  check (discount_amount >= 0),
  check (confidence_score is null or confidence_score between 0 and 1)
);
create index receipt_items_receipt_idx on public.receipt_items(receipt_id);
create index receipt_items_product_idx on public.receipt_items(product_id);
create index receipt_items_category_idx on public.receipt_items(category_id);

alter table public.upload_batches enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;

create policy "Read own upload batches" on public.upload_batches for select
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Create own upload batches" on public.upload_batches for insert
to authenticated
with check (user_id = (select auth.uid())
  and (household_id is null or public.is_household_member(household_id)));
-- Batch status updates: trusted backend only.

create policy "Read own or household receipts" on public.receipts for select
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Insert own or household receipts" on public.receipts for insert
to authenticated
with check (user_id = (select auth.uid())
  and (household_id is null or public.is_household_member(household_id)));
create policy "Update own or household receipts" on public.receipts for update
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)))
with check (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Delete own receipts" on public.receipts for delete
to authenticated using (user_id = (select auth.uid()));

create policy "Read accessible receipt items" on public.receipt_items for select
to authenticated
using (exists (
  select 1 from public.receipts r
  where r.id = receipt_id
    and (r.user_id = (select auth.uid())
      or (r.household_id is not null and public.is_household_member(r.household_id)))));
create policy "Insert accessible receipt items" on public.receipt_items for insert
to authenticated
with check (exists (
  select 1 from public.receipts r
  where r.id = receipt_id
    and (r.user_id = (select auth.uid())
      or (r.household_id is not null and public.is_household_member(r.household_id)))));
create policy "Update accessible receipt items" on public.receipt_items for update
to authenticated
using (exists (
  select 1 from public.receipts r
  where r.id = receipt_id
    and (r.user_id = (select auth.uid())
      or (r.household_id is not null and public.is_household_member(r.household_id)))))
with check (exists (
  select 1 from public.receipts r
  where r.id = receipt_id
    and (r.user_id = (select auth.uid())
      or (r.household_id is not null and public.is_household_member(r.household_id)))));
create policy "Delete accessible receipt items" on public.receipt_items for delete
to authenticated
using (exists (
  select 1 from public.receipts r
  where r.id = receipt_id
    and (r.user_id = (select auth.uid())
      or (r.household_id is not null and public.is_household_member(r.household_id)))));
