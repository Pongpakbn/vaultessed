-- ============================================================
-- Personal Finance Dashboard — Supabase schema
--
-- How to apply: Supabase Dashboard → SQL Editor → paste → Run
-- (or `supabase db push` with the CLI). Idempotent — safe to re-run.
--
-- Demo-stage access model: there is no login yet, so RLS policies
-- below allow the anon key to read/write rows belonging to the single
-- demo user ('user-001'). When authentication is added, replace the
-- `user_id = 'user-001'` checks with `auth.uid() = user_id`.
-- ============================================================

-- ---------- Enums ----------
do $$ begin
  create type public.expense_status as enum ('pending', 'confirmed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_source as enum ('web', 'discord_text', 'discord_receipt');
exception when duplicate_object then null; end $$;

-- ---------- Profiles ----------
create table if not exists public.profiles (
  id          text primary key,
  display_name text not null,
  currency    text not null default 'THB'
);

-- ---------- Expenses ----------
create table if not exists public.expenses (
  id             text primary key default gen_random_uuid()::text,
  user_id        text not null default 'user-001',
  amount         numeric(12,2) not null check (amount > 0),
  merchant_name  text,
  expense_date   date not null,
  category       text not null,
  payment_method text,
  source         public.expense_source not null default 'web',
  status         public.expense_status not null default 'pending',
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists expenses_user_date_idx
  on public.expenses (user_id, expense_date desc);

-- ---------- Incomes ----------
create table if not exists public.incomes (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null default 'user-001',
  amount      numeric(12,2) not null check (amount > 0),
  income_date date not null,
  income_type text not null,
  source      text not null,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists incomes_user_date_idx
  on public.incomes (user_id, income_date desc);

-- ---------- Recurring bills ----------
create table if not exists public.recurring_bills (
  id        text primary key default gen_random_uuid()::text,
  user_id   text not null default 'user-001',
  name      text not null,
  amount    numeric(12,2) not null check (amount > 0),
  due_day   integer not null check (due_day between 1 and 31),
  category  text not null,
  is_active boolean not null default true
);
create index if not exists recurring_bills_user_idx
  on public.recurring_bills (user_id);

-- ---------- Budgets ----------
create table if not exists public.budgets (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null default 'user-001',
  category    text not null,
  month_start date not null,
  amount      numeric(12,2) not null check (amount > 0),
  unique (user_id, category, month_start)
);
create index if not exists budgets_user_month_idx
  on public.budgets (user_id, month_start desc);

-- ============================================================
-- Row Level Security — demo policies (see note at the top).
-- ============================================================
alter table public.profiles       enable row level security;
alter table public.expenses       enable row level security;
alter table public.incomes        enable row level security;
alter table public.recurring_bills enable row level security;
alter table public.budgets        enable row level security;

-- profiles
drop policy if exists profiles_demo_all on public.profiles;
create policy profiles_demo_all on public.profiles
  for all using (id = 'user-001') with check (id = 'user-001');

-- expenses
drop policy if exists expenses_demo_all on public.expenses;
create policy expenses_demo_all on public.expenses
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- incomes
drop policy if exists incomes_demo_all on public.incomes;
create policy incomes_demo_all on public.incomes
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- recurring_bills
drop policy if exists recurring_bills_demo_all on public.recurring_bills;
create policy recurring_bills_demo_all on public.recurring_bills
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- budgets
drop policy if exists budgets_demo_all on public.budgets;
create policy budgets_demo_all on public.budgets
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- ============================================================
-- Seed data — mirrors src/lib/mock-data.ts so the dashboard keeps
-- showing the same figures after switching from mock to Supabase.
-- ============================================================
insert into public.profiles (id, display_name, currency)
values ('user-001', 'แม็กซ์', 'THB')
on conflict (id) do nothing;

insert into public.expenses
  (id, user_id, amount, merchant_name, expense_date, category, payment_method, source, status, note, created_at)
values
  ('exp-001', 'user-001', 6500.00, 'หอพักสุขุมวิท 71',          '2026-09-01', 'ที่อยู่อาศัย', 'โอนเงิน',          'web',            'confirmed', 'ค่าเช่าห้องเดือนกันยายน',            '2026-09-01 09:05'),
  ('exp-002', 'user-001',  155.00, 'อเมซอน คอฟฟี่',              '2026-09-03', 'อาหาร',        'เงินสด',            'web',            'confirmed', null,                                 '2026-09-03 08:20'),
  ('exp-003', 'user-001',   89.50, 'เซเว่นอีเลฟเว่น สาขา รัชดา 32','2026-09-05', 'อาหาร',        'เงินสด',            'web',            'confirmed', 'นมข้าวเช้า + ขนม',                  '2026-09-05 07:45'),
  ('exp-004', 'user-001',  419.00, 'Netflix',                     '2026-09-06', 'บันเทิง',       'บัตรเครดิต',       'web',            'confirmed', 'แพ็กเกจมาตรฐานรายเดือน',            '2026-09-06 00:10'),
  ('exp-005', 'user-001', 1240.00, 'การไฟฟ้านครหลวง (MEA)',      '2026-09-08', 'บิล',          'โอนเงิน',          'discord_receipt', 'pending',   'ส่งสลิปเข้า Discord แล้ว รอตรวจสอบยอด','2026-09-08 19:32'),
  ('exp-006', 'user-001',  500.00, 'Rabbit LINE Pay',             '2026-09-10', 'เดินทาง',      'กระเป๋าเงินดิจิทัล','web',            'confirmed', 'เติมเงิน BTS',                      '2026-09-10 08:00'),
  ('exp-007', 'user-001',  350.00, null,                          '2026-09-12', 'ช้อปปิ้ง',     'บัตรเดบิต',        'discord_text',    'pending',   'สั่งของบน Shopee ยังไม่ได้ใส่ชื่อร้าน','2026-09-12 21:15'),
  ('exp-008', 'user-001',  260.00, 'ร้านขายยาสวนหลวง',           '2026-09-15', 'สุขภาพ',       'เงินสด',            'web',            'confirmed', 'ยาแก้ปวดหัว + วิตามิน',             '2026-09-15 14:40'),
  ('exp-009', 'user-001', 1250.00, 'ร้านอาหารตำราไทย',           '2026-09-18', 'อาหาร',        'บัตรเครดิต',       'web',            'cancelled', 'ยกเลิกเพราะชำระซ้ำสองครั้ง',        '2026-09-18 20:05'),
  ('exp-010', 'user-001',  299.00, 'ร้านหนังสือวรรณกรรม',        '2026-09-21', 'การศึกษา',     'โอนเงิน',          'web',            'confirmed', null,                                 '2026-09-21 12:30'),
  ('exp-011', 'user-001',  800.00, 'ปั๊มน้ำมัน ป.ต.ท.',           '2026-08-28', 'เดินทาง',      'เงินสด',            'web',            'confirmed', 'เติมน้ำมันสิ้นเดือนก่อน',            '2026-08-28 17:20')
on conflict (id) do nothing;

insert into public.incomes
  (id, user_id, amount, income_date, income_type, source, note, created_at)
values
  ('inc-001', 'user-001', 45000.00, '2026-09-01', 'เงินเดือน', 'บริษัทสมมุติ จำกัด',           'เงินเดือนเดือนกันยายน', '2026-09-01 10:00'),
  ('inc-002', 'user-001', 12000.00, '2026-09-18', 'ฟรีแลนซ์',  'งานออกแบบเว็บไซต์ลูกค้ารายบุคคล', null,                   '2026-09-18 16:45'),
  ('inc-003', 'user-001',  1500.00, '2026-09-23', 'ขายของ',    'แอปฯ ขายของมือสอง',             'ขายคีย์บอร์ดเก่า',     '2026-09-23 19:10')
on conflict (id) do nothing;

insert into public.recurring_bills
  (id, user_id, name, amount, due_day, category, is_active)
values
  ('bill-001', 'user-001', 'ค่าเช่าหอพัก',            6500.00,  1, 'ที่อยู่อาศัย', true),
  ('bill-002', 'user-001', 'ค่าไฟฟ้า (ประมาณการ)',    1200.00, 10, 'บิล',         true),
  ('bill-003', 'user-001', 'ค่าอินเทอร์เน็ต AIS Fiber', 590.00, 15, 'บิล',         true),
  ('bill-004', 'user-001', 'Netflix',                  419.00,  6, 'บันเทิง',      true),
  ('bill-005', 'user-001', 'ค่าน้ำประปา',              180.00, 12, 'บิล',         false)
on conflict (id) do nothing;

insert into public.budgets
  (id, user_id, category, month_start, amount)
values
  ('budget-001', 'user-001', 'อาหาร',        '2026-09-01', 8000.00),
  ('budget-002', 'user-001', 'เดินทาง',      '2026-09-01',  480.00),
  ('budget-003', 'user-001', 'ช้อปปิ้ง',     '2026-09-01', 2000.00),
  ('budget-004', 'user-001', 'ที่อยู่อาศัย', '2026-09-01', 7000.00),
  ('budget-005', 'user-001', 'บันเทิง',      '2026-09-01', 1000.00),
  ('budget-006', 'user-001', 'สุขภาพ',       '2026-09-01', 1500.00)
on conflict (id) do nothing;
