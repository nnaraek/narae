-- SAVE AU 003: shared reference data (categories, merchants, products)

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  category_type text not null check (category_type in ('spending', 'savings', 'offer')),
  icon text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.categories (name, slug, category_type, sort_order) values
  ('Groceries', 'groceries', 'spending', 1),
  ('Fuel', 'fuel', 'spending', 2),
  ('Dining', 'dining', 'spending', 3),
  ('Transport', 'transport', 'spending', 4),
  ('Utilities', 'utilities', 'spending', 5),
  ('Mobile & Internet', 'mobile-internet', 'spending', 6),
  ('Shopping', 'shopping', 'spending', 7),
  ('Health', 'health', 'spending', 8),
  ('Entertainment', 'entertainment', 'spending', 9),
  ('Other', 'other', 'spending', 99);

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_name text not null,
  brand_name text,
  abn text,
  address text,
  suburb text,
  state text,
  postcode text,
  latitude double precision,
  longitude double precision,
  website_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (normalized_name, postcode)
);
create index merchants_name_idx on public.merchants(normalized_name);
create trigger merchants_updated_at before update on public.merchants
for each row execute function public.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_name text not null,
  brand text,
  barcode text,
  size_value numeric(12,3),
  size_unit text,
  category_id uuid references public.categories(id),
  canonical_product_id uuid references public.products(id),
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_name_idx on public.products(normalized_name);
create index products_barcode_idx on public.products(barcode);
create index products_category_idx on public.products(category_id);
create trigger products_updated_at before update on public.products
for each row execute function public.set_updated_at();

alter table public.categories enable row level security;
alter table public.merchants enable row level security;
alter table public.products enable row level security;

create policy "Authenticated read categories" on public.categories for select
to authenticated using (true);
create policy "Authenticated read merchants" on public.merchants for select
to authenticated using (true);
create policy "Authenticated read products" on public.products for select
to authenticated using (true);

-- Writes to merchants/products are admin / Edge Function (service_role) only.
