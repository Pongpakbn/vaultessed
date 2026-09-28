// Fictional mock data for the frontend stage — never real data.
// Dates are anchored around September 2026. Nothing here persists:
// refreshing resets everything back to these defaults.

import type {
  Budget,
  Expense,
  Income,
  Profile,
  RecurringBill,
} from "@/types/finance";

export const MOCK_USER_ID = "user-001";

/** Mock starting balance used by the dashboard summary (before current-month flows). */
export const MOCK_STARTING_BALANCE = 30_000;

/** Mock "safe to spend" figure shown on the dashboard. */
export const MOCK_SAFE_TO_SPEND = 4_200;

export const mockProfile: Profile = {
  id: MOCK_USER_ID,
  displayName: "แม็กซ์",
  currency: "THB",
};

export const mockExpenses: Expense[] = [
  {
    id: "exp-001",
    userId: MOCK_USER_ID,
    amount: 6_500,
    merchantName: "หอพักสุขุมวิท 71",
    expenseDate: "2026-09-01",
    category: "ที่อยู่อาศัย",
    paymentMethod: "โอนเงิน",
    source: "web",
    status: "confirmed",
    note: "ค่าเช่าห้องเดือนกันยายน",
    createdAt: "2026-09-01T09:05:00",
  },
  {
    id: "exp-002",
    userId: MOCK_USER_ID,
    amount: 155,
    merchantName: "อเมซอน คอฟฟี่",
    expenseDate: "2026-09-03",
    category: "อาหาร",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: null,
    createdAt: "2026-09-03T08:20:00",
  },
  {
    id: "exp-003",
    userId: MOCK_USER_ID,
    amount: 89.5,
    merchantName: "เซเว่นอีเลฟเว่น สาขา รัชดา 32",
    expenseDate: "2026-09-05",
    category: "อาหาร",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: "นมข้าวเช้า + ขนม",
    createdAt: "2026-09-05T07:45:00",
  },
  {
    id: "exp-004",
    userId: MOCK_USER_ID,
    amount: 419,
    merchantName: "Netflix",
    expenseDate: "2026-09-06",
    category: "บันเทิง",
    paymentMethod: "บัตรเครดิต",
    source: "web",
    status: "confirmed",
    note: "แพ็กเกจมาตรฐานรายเดือน",
    createdAt: "2026-09-06T00:10:00",
  },
  {
    id: "exp-005",
    userId: MOCK_USER_ID,
    amount: 1_240,
    merchantName: "การไฟฟ้านครหลวง (MEA)",
    expenseDate: "2026-09-08",
    category: "บิล",
    paymentMethod: "โอนเงิน",
    source: "discord_receipt",
    status: "pending",
    note: "ส่งสลิปเข้า Discord แล้ว รอตรวจสอบยอด",
    createdAt: "2026-09-08T19:32:00",
  },
  {
    id: "exp-006",
    userId: MOCK_USER_ID,
    amount: 500,
    merchantName: "Rabbit LINE Pay",
    expenseDate: "2026-09-10",
    category: "เดินทาง",
    paymentMethod: "กระเป๋าเงินดิจิทัล",
    source: "web",
    status: "confirmed",
    note: "เติมเงิน BTS",
    createdAt: "2026-09-10T08:00:00",
  },
  {
    id: "exp-007",
    userId: MOCK_USER_ID,
    amount: 350,
    merchantName: null,
    expenseDate: "2026-09-12",
    category: "ช้อปปิ้ง",
    paymentMethod: "บัตรเดบิต",
    source: "discord_text",
    status: "pending",
    note: "สั่งของบน Shopee ยังไม่ได้ใส่ชื่อร้าน",
    createdAt: "2026-09-12T21:15:00",
  },
  {
    id: "exp-008",
    userId: MOCK_USER_ID,
    amount: 260,
    merchantName: "ร้านขายยาสวนหลวง",
    expenseDate: "2026-09-15",
    category: "สุขภาพ",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: "ยาแก้ปวดหัว + วิตามิน",
    createdAt: "2026-09-15T14:40:00",
  },
  {
    id: "exp-009",
    userId: MOCK_USER_ID,
    amount: 1_250,
    merchantName: "ร้านอาหารตำราไทย",
    expenseDate: "2026-09-18",
    category: "อาหาร",
    paymentMethod: "บัตรเครดิต",
    source: "web",
    status: "cancelled",
    note: "ยกเลิกเพราะชำระซ้ำสองครั้ง",
    createdAt: "2026-09-18T20:05:00",
  },
  {
    id: "exp-010",
    userId: MOCK_USER_ID,
    amount: 299,
    merchantName: "ร้านหนังสือวรรณกรรม",
    expenseDate: "2026-09-21",
    category: "การศึกษา",
    paymentMethod: "โอนเงิน",
    source: "web",
    status: "confirmed",
    note: null,
    createdAt: "2026-09-21T12:30:00",
  },
  {
    id: "exp-011",
    userId: MOCK_USER_ID,
    amount: 800,
    merchantName: "ปั๊มน้ำมัน ป.ต.ท.",
    expenseDate: "2026-08-28",
    category: "เดินทาง",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: "เติมน้ำมันสิ้นเดือนก่อน",
    createdAt: "2026-08-28T17:20:00",
  },
];

export const mockIncomes: Income[] = [
  {
    id: "inc-001",
    userId: MOCK_USER_ID,
    amount: 45_000,
    incomeDate: "2026-09-01",
    incomeType: "เงินเดือน",
    source: "บริษัทสมมุติ จำกัด",
    note: "เงินเดือนเดือนกันยายน",
    createdAt: "2026-09-01T10:00:00",
  },
  {
    id: "inc-002",
    userId: MOCK_USER_ID,
    amount: 12_000,
    incomeDate: "2026-09-18",
    incomeType: "ฟรีแลนซ์",
    source: "งานออกแบบเว็บไซต์ลูกค้ารายบุคคล",
    note: null,
    createdAt: "2026-09-18T16:45:00",
  },
  {
    id: "inc-003",
    userId: MOCK_USER_ID,
    amount: 1_500,
    incomeDate: "2026-09-23",
    incomeType: "ขายของ",
    source: "แอปฯ ขายของมือสอง",
    note: "ขายคีย์บอร์ดเก่า",
    createdAt: "2026-09-23T19:10:00",
  },
];

export const mockRecurringBills: RecurringBill[] = [
  {
    id: "bill-001",
    userId: MOCK_USER_ID,
    name: "ค่าเช่าหอพัก",
    amount: 6_500,
    dueDay: 1,
    category: "ที่อยู่อาศัย",
    isActive: true,
  },
  {
    id: "bill-002",
    userId: MOCK_USER_ID,
    name: "ค่าไฟฟ้า (ประมาณการ)",
    amount: 1_200,
    dueDay: 10,
    category: "บิล",
    isActive: true,
  },
  {
    id: "bill-003",
    userId: MOCK_USER_ID,
    name: "ค่าอินเทอร์เน็ต AIS Fiber",
    amount: 590,
    dueDay: 15,
    category: "บิล",
    isActive: true,
  },
  {
    id: "bill-004",
    userId: MOCK_USER_ID,
    name: "Netflix",
    amount: 419,
    dueDay: 6,
    category: "บันเทิง",
    isActive: true,
  },
  {
    id: "bill-005",
    userId: MOCK_USER_ID,
    name: "ค่าน้ำประปา",
    amount: 180,
    dueDay: 12,
    category: "บิล",
    isActive: false,
  },
];

export const mockBudgets: Budget[] = [
  {
    id: "budget-001",
    userId: MOCK_USER_ID,
    category: "อาหาร",
    monthStart: "2026-09-01",
    amount: 8_000,
  },
  {
    id: "budget-002",
    userId: MOCK_USER_ID,
    category: "เดินทาง",
    monthStart: "2026-09-01",
    amount: 480,
  },
  {
    id: "budget-003",
    userId: MOCK_USER_ID,
    category: "ช้อปปิ้ง",
    monthStart: "2026-09-01",
    amount: 2_000,
  },
  {
    id: "budget-004",
    userId: MOCK_USER_ID,
    category: "ที่อยู่อาศัย",
    monthStart: "2026-09-01",
    amount: 7_000,
  },
  {
    id: "budget-005",
    userId: MOCK_USER_ID,
    category: "บันเทิง",
    monthStart: "2026-09-01",
    amount: 1_000,
  },
  {
    id: "budget-006",
    userId: MOCK_USER_ID,
    category: "สุขภาพ",
    monthStart: "2026-09-01",
    amount: 1_500,
  },
];

/* ============================================================
   Chart datasets (frontend + mock stage).
   September 2026 figures are consistent with mockExpenses /
   mockIncomes / mockBudgets above; earlier months are invented
   history. The cash-flow series ends at the same balance the
   dashboard summary card shows (MOCK_STARTING_BALANCE + all
   income − all confirmed expenses).
   ============================================================ */

export type MonthlyFinancePoint = {
  monthKey: string;
  monthLabel: string;
  income: number;
  expense: number;
};

/** Last 6 months of income vs expense (ก.ย. is the current, partial month). */
export const monthlyFinancialData: MonthlyFinancePoint[] = [
  { monthKey: "2026-04", monthLabel: "เม.ย.", income: 45_000, expense: 31_200 },
  { monthKey: "2026-05", monthLabel: "พ.ค.", income: 53_000, expense: 33_800 },
  { monthKey: "2026-06", monthLabel: "มิ.ย.", income: 45_000, expense: 29_500 },
  { monthKey: "2026-07", monthLabel: "ก.ค.", income: 57_000, expense: 34_200 },
  { monthKey: "2026-08", monthLabel: "ส.ค.", income: 51_500, expense: 30_900 },
  { monthKey: "2026-09", monthLabel: "ก.ย.", income: 58_500, expense: 8_222.5 },
];
