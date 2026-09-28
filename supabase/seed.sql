-- ============================================================
-- OPTIONAL demo seed — mirrors src/lib/mock-data.ts.
-- Run this ONLY if you want the dashboard to show sample figures;
-- skip it to start with an empty app (empty states everywhere).
-- Idempotent — safe to re-run.
-- ============================================================

insert into public.profiles (id, display_name, currency, starting_balance)
values ('user-001', 'แม็กซ์', 'THB', 30000.00)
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
