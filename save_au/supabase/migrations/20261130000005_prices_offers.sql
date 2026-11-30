-- SAVE AU 005: external/verified price observations and offers
-- Receipt-based prices are queried from receipt_items of confirmed receipts.

create table public.price_observations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  merchant_id uuid references public.merchants(id),
  state text,
  postcode text,
  price numeric(12,2) not null,
  quantity numeric(12,3) not null default 1,
  size_value numeric(12,3),
  size_unit text,
  unit_price numeric(12,4),
  currency_code text not null default 'AUD',
  source_type text not null
    check (source_type in ('external_feed','merchant_feed','admin_verified')),
  source_url text,
  observed_at timestamptz not null default now(),
  expires_at timestamptz,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  created_at timestamptz not null default now(),
  check (price >= 0),
  check (quantity > 0)
);
create index price_observations_product_date_idx
on public.price_observations(product_id, observed_at desc);
create index price_observations_location_idx
on public.price_observations(state, postcode);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category_id uuid references public.categories(id),
  merchant_id uuid references public.merchants(id),
  price numeric(12,2),
  discount_price numeric(12,2),
  state text,
  postcode text,
  eligibility text,
  source_url text,
  source_name text,
  source_type text not null default 'manual',
  status text not null default 'draft'
    check (status in ('draft','pending','published','expired','rejected')),
  verified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offers_status_expiry_idx on public.offers(status, expires_at);
create index offers_category_location_idx on public.offers(category_id, state, postcode);
create trigger offers_updated_at before update on public.offers
for each row execute function public.set_updated_at();

alter table public.price_observations enable row level security;
alter table public.offers enable row level security;

create policy "Authenticated read verified prices" on public.price_observations for select
to authenticated using (verification_status = 'verified');
create policy "Authenticated read published offers" on public.offers for select
to authenticated
using (status = 'published' and (expires_at is null or expires_at > now()));
-- Writes: admin / service_role only.
