-- =====================================================================
--  THE LEDGER - Supabase database setup
--  Paste this WHOLE file into: Supabase Dashboard > SQL Editor > New query > Run
--  It is safe to read: every table is private to the logged-in user (RLS).
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. ACCOUNTS  (cash, bank, UPI, wallet, credit cards)
-- ---------------------------------------------------------------------
create table if not exists public.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name             text not null,
  type             text not null check (type in ('cash','bank','upi','wallet','credit')),
  opening_balance  numeric(14,2) not null default 0,   -- for credit cards: amount already owed
  credit_limit     numeric(14,2),
  statement_day    int check (statement_day between 1 and 31),
  due_day          int check (due_day between 1 and 31),
  color            text default '#2f5d8a',
  archived         boolean not null default false,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. CATEGORIES
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  kind        text not null default 'expense' check (kind in ('expense','income','investment')),
  color       text default '#7b2d26',
  budget      numeric(14,2) not null default 0,         -- monthly budget (expense categories)
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. LOANS / EMIs
-- ---------------------------------------------------------------------
create table if not exists public.loans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  principal      numeric(14,2) not null default 0,
  emi            numeric(14,2) not null default 0,
  tenure_months  int not null default 12,
  start_date     date not null default current_date,
  emi_day        int check (emi_day between 1 and 31),
  account_id     uuid references public.accounts(id) on delete set null,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. RECURRING (rent, subscriptions, SIPs, salary, EMIs...)
-- ---------------------------------------------------------------------
create table if not exists public.recurring (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type          text not null check (type in ('expense','income','investment')),
  amount        numeric(14,2) not null,
  category_id   uuid references public.categories(id) on delete set null,
  account_id    uuid references public.accounts(id) on delete set null,
  note          text,
  day_of_month  int not null check (day_of_month between 1 and 31),
  start_date    date not null default current_date,
  last_run      date,
  active        boolean not null default true,
  remind        boolean not null default true,
  loan_id       uuid references public.loans(id) on delete set null,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. TRANSACTIONS  (the main table)
--    type: expense | income | investment | transfer | card_payment | settle
-- ---------------------------------------------------------------------
create table if not exists public.transactions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type           text not null check (type in ('expense','income','investment','transfer','card_payment','settle')),
  amount         numeric(14,2) not null check (amount >= 0),
  date           date not null default current_date,
  category_id    uuid references public.categories(id) on delete set null,
  account_id     uuid references public.accounts(id) on delete restrict,
  to_account_id  uuid references public.accounts(id) on delete restrict,
  note           text,
  split_with     text,                                   -- friend's name for shared expenses
  owed_amount    numeric(14,2) not null default 0,       -- how much the friend owes you
  settled        boolean not null default false,
  receipt_path   text,                                   -- file in the 'receipts' storage bucket
  recurring_id   uuid references public.recurring(id) on delete set null,
  loan_id        uuid references public.loans(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);

-- ---------------------------------------------------------------------
-- 6. GOALS
-- ---------------------------------------------------------------------
create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  target      numeric(14,2) not null default 0,
  saved       numeric(14,2) not null default 0,
  deadline    date,
  color       text default '#3e7d4f',
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 7. SETTINGS (one row per user; the row id IS the user id)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id              uuid primary key references auth.users(id) on delete cascade,
  monthly_limit   numeric(14,2) not null default 0,
  income_target   numeric(14,2) not null default 0,   -- expected salary per month
  invest_target   numeric(14,2) not null default 0,   -- how much you want to invest per month
  templates       jsonb not null default '[]'::jsonb, -- favourite one-tap entries
  created_at      timestamptz not null default now()
);

-- =====================================================================
--  PERMISSIONS: let logged-in users use the tables (RLS below limits them to their own rows).
--  Newer Supabase projects do not do this automatically.
-- =====================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;


-- =====================================================================
--  SECURITY: Row Level Security - each user sees ONLY their own rows
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','loans','recurring','transactions','goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

alter table public.settings enable row level security;
drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings for all to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- =====================================================================
--  RECEIPT PHOTOS: private storage bucket, files live in <user_id>/...
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipts read"   on storage.objects;
drop policy if exists "receipts upload" on storage.objects;
drop policy if exists "receipts delete" on storage.objects;

create policy "receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "receipts upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "receipts delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
--  REALTIME: so a change on your phone appears on your desktop instantly
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','loans','recurring','transactions','goals','settings'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Done! You should see "Success. No rows returned".
