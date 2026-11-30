-- SAVE AU 002: profiles, households, membership, access helper, RLS

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  country_code text not null default 'AU',
  state text,
  postcode text,
  currency_code text not null default 'AUD',
  household_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_user_id uuid not null references auth.users(id),
  country_code text not null default 'AU',
  state text,
  postcode text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger households_updated_at
before update on public.households
for each row execute function public.set_updated_at();

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  unique (household_id, user_id)
);

create index household_members_user_idx on public.household_members(user_id);
create index household_members_household_idx on public.household_members(household_id);

-- Household creator becomes owner automatically.
create or replace function public.add_household_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.household_members (household_id, user_id, role)
  values (new.id, new.owner_user_id, 'owner');
  return new;
end;
$$;

create trigger household_owner_membership
after insert on public.households
for each row execute function public.add_household_owner();

-- Membership check used by every household-scoped RLS policy.
create or replace function public.is_household_member(target_household uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members hm
    where hm.household_id = target_household
      and hm.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_household_member(uuid) from public;
grant execute on function public.is_household_member(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;

create policy "Users read own profile" on public.profiles for select
to authenticated using (id = (select auth.uid()));
create policy "Users insert own profile" on public.profiles for insert
to authenticated with check (id = (select auth.uid()));
create policy "Users update own profile" on public.profiles for update
to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Members read households" on public.households for select
to authenticated using (public.is_household_member(id));
create policy "Users create households" on public.households for insert
to authenticated with check (owner_user_id = (select auth.uid()));
create policy "Owners update households" on public.households for update
to authenticated using (owner_user_id = (select auth.uid()))
with check (owner_user_id = (select auth.uid()));

create policy "Members read household membership" on public.household_members for select
to authenticated
using (user_id = (select auth.uid()) or public.is_household_member(household_id));

-- No client INSERT/UPDATE/DELETE policy on household_members on purpose:
-- invitations, joins, leaves and role changes go through Edge Functions
-- (household-invite / household-join / household-leave) using service_role.
