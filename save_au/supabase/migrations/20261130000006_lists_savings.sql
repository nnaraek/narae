-- SAVE AU 006: shopping lists, savings goals, savings records

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  name text not null default 'My shopping list',
  status text not null default 'active' check (status in ('active','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  shopping_list_id uuid not null references public.shopping_lists(id) on delete cascade,
  product_id uuid references public.products(id),
  item_name text not null,
  quantity numeric(12,3) not null default 1,
  size_value numeric(12,3),
  size_unit text,
  is_checked boolean not null default false,
  created_at timestamptz not null default now(),
  check (quantity > 0)
);
create index shopping_lists_user_idx on public.shopping_lists(user_id);
create index shopping_list_items_list_idx on public.shopping_list_items(shopping_list_id);
create trigger shopping_lists_updated_at before update on public.shopping_lists
for each row execute function public.set_updated_at();

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  title text not null,
  target_amount numeric(12,2) not null,
  period text not null default 'monthly' check (period in ('weekly','monthly','yearly','custom')),
  start_date date not null default current_date,
  end_date date,
  status text not null default 'active' check (status in ('active','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((user_id is not null and household_id is null)
      or (user_id is null and household_id is not null)),
  check (target_amount > 0),
  check (end_date is null or end_date >= start_date)
);
create index savings_goals_user_idx on public.savings_goals(user_id);
create index savings_goals_household_idx on public.savings_goals(household_id);
create trigger savings_goals_updated_at before update on public.savings_goals
for each row execute function public.set_updated_at();

-- verified_saving (actual) and estimated_saving are kept apart by record_type.
create table public.savings_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  goal_id uuid references public.savings_goals(id) on delete set null,
  amount numeric(12,2) not null,
  record_type text not null check (record_type in ('verified_saving','estimated_saving')),
  verification_type text,
  description text,
  recorded_at timestamptz not null default now(),
  check ((user_id is not null and household_id is null)
      or (user_id is null and household_id is not null)),
  check (amount >= 0)
);
create index savings_records_user_date_idx on public.savings_records(user_id, recorded_at desc);
create index savings_records_household_date_idx on public.savings_records(household_id, recorded_at desc);

alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_records enable row level security;

create policy "Read accessible shopping lists" on public.shopping_lists for select
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Create own shopping lists" on public.shopping_lists for insert
to authenticated
with check (user_id = (select auth.uid())
  and (household_id is null or public.is_household_member(household_id)));
create policy "Update accessible shopping lists" on public.shopping_lists for update
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)))
with check (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));

create policy "Read accessible shopping items" on public.shopping_list_items for select
to authenticated
using (exists (select 1 from public.shopping_lists sl
  where sl.id = shopping_list_id
    and (sl.user_id = (select auth.uid())
      or (sl.household_id is not null and public.is_household_member(sl.household_id)))));
create policy "Manage accessible shopping items" on public.shopping_list_items for all
to authenticated
using (exists (select 1 from public.shopping_lists sl
  where sl.id = shopping_list_id
    and (sl.user_id = (select auth.uid())
      or (sl.household_id is not null and public.is_household_member(sl.household_id)))))
with check (exists (select 1 from public.shopping_lists sl
  where sl.id = shopping_list_id
    and (sl.user_id = (select auth.uid())
      or (sl.household_id is not null and public.is_household_member(sl.household_id)))));

create policy "Read accessible savings goals" on public.savings_goals for select
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Create own savings goals" on public.savings_goals for insert
to authenticated
with check (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Update accessible savings goals" on public.savings_goals for update
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)))
with check (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));

create policy "Read accessible savings records" on public.savings_records for select
to authenticated
using (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
create policy "Create own savings records" on public.savings_records for insert
to authenticated
with check (user_id = (select auth.uid())
  or (household_id is not null and public.is_household_member(household_id)));
