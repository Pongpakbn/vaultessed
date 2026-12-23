// Fictional data used ONLY as the offline fallback: when Supabase
// credentials are missing (or a fetch fails) the app shows these
// instead of an empty screen. With Supabase configured the database
// is the single source of truth — real data replaces all of this on
// load, and an empty database shows the app's empty states.

import { demoAnalysisFor } from "@/lib/demo-accounts";
import { todayInBangkok } from "@/lib/dates";
import { addDaysISO } from "@/lib/finance-calc";
import type { InstallmentPlan } from "@/lib/installments";
import type {
  Budget,
  Expense,
  Income,
  Profile,
  RecurringBill,
} from "@/types/finance";

export const MOCK_USER_ID = "user-001";

export const mockProfile: Profile = {
  id: MOCK_USER_ID,
  displayName: "Max",
  username: null,
};

const baseExpenses: Expense[] = [
  {
    id: "exp-001",
    userId: MOCK_USER_ID,
    amount: 6_500,
    merchantName: "Sukhumvit 71 Apartment",
    expenseDate: "2026-09-01",
    category: "ที่อยู่อาศัย",
    paymentMethod: "โอนเงิน",
    source: "web",
    status: "confirmed",
    note: "September rent",
    createdAt: "2026-09-01T09:05:00",
  },
  {
    id: "exp-002",
    userId: MOCK_USER_ID,
    amount: 155,
    merchantName: "Amazon Coffee",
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
    merchantName: "7-Eleven Ratchada 32",
    expenseDate: "2026-09-05",
    category: "อาหาร",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: "Milk, breakfast and snacks",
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
    note: "Standard monthly plan",
    createdAt: "2026-09-06T00:10:00",
  },
  {
    id: "exp-005",
    userId: MOCK_USER_ID,
    amount: 1_240,
    merchantName: "Metropolitan Electricity Authority (MEA)",
    expenseDate: "2026-09-08",
    category: "สาธารณูปโภค",
    paymentMethod: "โอนเงิน",
    source: "web",
    status: "pending",
    note: "Sample entry with an unconfirmed amount",
    createdAt: "2026-09-08T19:32:00",
  },
  {
    id: "exp-006",
    userId: MOCK_USER_ID,
    amount: 500,
    merchantName: "Rabbit card top-up",
    expenseDate: "2026-09-10",
    category: "เดินทาง",
    paymentMethod: "กระเป๋าเงินดิจิทัล",
    source: "web",
    status: "confirmed",
    note: "BTS top-up",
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
    source: "web",
    status: "pending",
    note: "Shopee order, merchant name not added yet",
    createdAt: "2026-09-12T21:15:00",
  },
  {
    id: "exp-008",
    userId: MOCK_USER_ID,
    amount: 260,
    merchantName: "Suan Luang Pharmacy",
    expenseDate: "2026-09-15",
    category: "สุขภาพ",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: "Painkillers and vitamins",
    createdAt: "2026-09-15T14:40:00",
  },
  {
    id: "exp-009",
    userId: MOCK_USER_ID,
    amount: 1_250,
    merchantName: "Tamra Thai Restaurant",
    expenseDate: "2026-09-18",
    category: "อาหาร",
    paymentMethod: "บัตรเครดิต",
    source: "web",
    status: "cancelled",
    note: "Cancelled, paid twice by mistake",
    createdAt: "2026-09-18T20:05:00",
  },
  {
    id: "exp-010",
    userId: MOCK_USER_ID,
    amount: 299,
    merchantName: "Wannakam Bookshop",
    expenseDate: "2026-09-21",
    category: "การศึกษา",
    paymentMethod: "โอนเงิน",
    source: "web",
    status: "confirmed",
    note: null,
    createdAt: "2026-09-21T12:30:00",
  },
  {
    id: "exp-012",
    userId: MOCK_USER_ID,
    amount: 200,
    merchantName: "PromptPay transfer 08x-xxx-1234",
    expenseDate: "2026-09-20",
    category: "อื่น ๆ",
    paymentMethod: "โอนเงิน",
    source: "web",
    status: "confirmed",
    note: "Not categorized yet (sample for the review queue)",
    createdAt: "2026-09-20T13:10:00",
  },
  {
    id: "exp-011",
    userId: MOCK_USER_ID,
    amount: 800,
    merchantName: "PTT petrol station",
    expenseDate: "2026-08-28",
    category: "เดินทาง",
    paymentMethod: "เงินสด",
    source: "web",
    status: "confirmed",
    note: "End-of-month fill-up",
    createdAt: "2026-08-28T17:20:00",
  },
];

const baseIncomes: Income[] = [
  {
    id: "inc-001",
    userId: MOCK_USER_ID,
    amount: 45_000,
    incomeDate: "2026-09-01",
    incomeType: "เงินเดือน",
    source: "web",
    note: "Monthly salary",
    createdAt: "2026-09-01T10:00:00",
  },
  {
    id: "inc-002",
    userId: MOCK_USER_ID,
    amount: 12_000,
    incomeDate: "2026-09-18",
    incomeType: "ฟรีแลนซ์",
    source: "web",
    note: "Website design for a private client",
    createdAt: "2026-09-18T16:45:00",
  },
  {
    id: "inc-003",
    userId: MOCK_USER_ID,
    amount: 1_500,
    incomeDate: "2026-09-23",
    incomeType: "ขายของ",
    source: "web",
    note: "Sold an old keyboard",
    createdAt: "2026-09-23T19:10:00",
  },
];

const baseRecurringBills: RecurringBill[] = [
  {
    id: "bill-001",
    lastPaidDueDate: "2026-09-01",
    userId: MOCK_USER_ID,
    name: "Apartment rent",
    amount: 6_500,
    frequency: "monthly",
    dueDay: 1,
    dueMonth: null,
    category: "ที่อยู่อาศัย",
    isActive: true,
  },
  {
    id: "bill-002",
    lastPaidDueDate: "2026-09-10",
    userId: MOCK_USER_ID,
    name: "Electricity (estimate)",
    amount: 1_200,
    frequency: "monthly",
    dueDay: 10,
    dueMonth: null,
    category: "สาธารณูปโภค",
    isActive: true,
  },
  {
    id: "bill-003",
    userId: MOCK_USER_ID,
    name: "AIS Fiber internet",
    amount: 590,
    frequency: "monthly",
    dueDay: 15,
    dueMonth: null,
    category: "สาธารณูปโภค",
    isActive: true,
  },
  {
    id: "bill-004",
    lastPaidDueDate: "2026-09-06",
    userId: MOCK_USER_ID,
    name: "Netflix",
    amount: 419,
    frequency: "monthly",
    dueDay: 6,
    dueMonth: null,
    category: "บันเทิง",
    isActive: true,
  },
  {
    id: "bill-005",
    userId: MOCK_USER_ID,
    name: "Water",
    amount: 180,
    frequency: "monthly",
    dueDay: 12,
    dueMonth: null,
    category: "สาธารณูปโภค",
    isActive: false,
  },
];

const baseBudgets: Budget[] = [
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

// The rows above were written for September 2026 (the "anchor" month). Shift them so that month
// lands on the current Bangkok month, or the demo dashboard, budgets and reports show ฿0 for
// "this month" as soon as the calendar moves on. Days are clamped to today and to the month length,
// so no demo row is dated in the future.
const ANCHOR_YEAR = 2026;
const ANCHOR_MONTH = 9;

function shiftDemoDate(iso: string, today: string = todayInBangkok(), monthsBack = 0): string {
  const [ty, tm, td] = today.split("-").map(Number);
  const offset = (ty - ANCHOR_YEAR) * 12 + (tm - ANCHOR_MONTH) - monthsBack;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const total = y * 12 + (m - 1) + offset;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const monthLength = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const isCurrentMonth = year === ty && month === tm;
  const day = Math.min(d, monthLength, isCurrentMonth ? td : monthLength);
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return date + iso.slice(10);
}

/** Exported for tests: shift any anchor-month ISO date (or timestamp) relative to `today`. */
export { shiftDemoDate };

// Same anchor-month shift as the rows below. Without createdAt the schedule starts "today", so every due day
// before today was skipped and the Bills page showed 0 overdue, 0 unpaid, 0 paid next to 4 active bills.
// Rent, Netflix and electricity are marked paid this month; the internet bill (15th) is left unpaid.
export const mockRecurringBills: RecurringBill[] = baseRecurringBills.map(bill => ({
  ...bill,
  createdAt: shiftDemoDate("2026-08-20T09:00:00"),
  lastPaidDueDate: bill.lastPaidDueDate ? shiftDemoDate(bill.lastPaidDueDate) : null,
}));


type DemoSeed = { expenses: Expense[]; incomes: Income[]; budgets: Budget[] };
let seedCache: { day: string; seed: DemoSeed } | null = null;

/**
 * The demo rows shifted to `today`'s month, rebuilt when the Bangkok day changes. They used to be shifted once
 * when this module loaded, so a server that stayed up across a month change rendered last month's demo data
 * while the browser rendered this month's: ฿0 on the server, a hydration error, and stale numbers.
 */
/** One sample SPayLater plan (3 terms, the first due in 10 days), so the installments section shows what a plan looks like. */
export function demoInstallmentPlans(today: string = todayInBangkok()): InstallmentPlan[] {
  return [{
    id: "plan-demo-1",
    name: "SPayLater (sample)",
    isActive: true,
    accountId: "acc-demo-4",
    terms: [10, 40, 70].map((days, i) => ({ dueDate: addDaysISO(today, days), amount: i === 2 ? 1_150 : 1_200 })),
  }];
}

/** Sample entries are spread over the sample accounts (null = no account, so the "unassigned" line has a case). */
const DEMO_SPREAD = ["acc-demo-1", "acc-demo-4", "acc-demo-3", "acc-demo-1", "acc-demo-4", null, "acc-demo-3"];

/**
 * Last month's sample rows: a few of this month's confirmed rows moved back one month at slightly different
 * amounts. Without them every month-over-month figure in the sample reports compared against nothing
 * (the sample once showed "+953% vs last month" because last month held a single ฿800 row).
 */
function previousMonthRows(today: string) {
  const expenses = baseExpenses.filter(row => row.status === "confirmed").slice(0, 10).map((row, i) => ({
    ...row,
    id: `${row.id}-prev`,
    amount: Math.round(row.amount * (i % 2 ? 0.9 : 1.1) * 100) / 100,
    analysis: row.analysis ?? demoAnalysisFor(DEMO_SPREAD[i % DEMO_SPREAD.length]),
    expenseDate: shiftDemoDate(row.expenseDate, today, 1),
    createdAt: shiftDemoDate(row.createdAt, today, 1),
  }));
  const incomes = baseIncomes.slice(0, 2).map(row => ({
    ...row,
    id: `${row.id}-prev`,
    analysis: row.analysis ?? demoAnalysisFor("acc-demo-1"),
    incomeDate: shiftDemoDate(row.incomeDate, today, 1),
    createdAt: shiftDemoDate(row.createdAt, today, 1),
  }));
  return { expenses, incomes };
}

export function demoSeed(today: string = todayInBangkok()): DemoSeed {
  if (seedCache?.day !== today) {
    const previous = previousMonthRows(today);
    seedCache = {
      day: today,
      seed: {
        expenses: [...baseExpenses.map((row, i) => ({ ...row, analysis: row.analysis ?? demoAnalysisFor(DEMO_SPREAD[i % DEMO_SPREAD.length]), expenseDate: shiftDemoDate(row.expenseDate, today), createdAt: shiftDemoDate(row.createdAt, today) })), ...previous.expenses],
        incomes: [...baseIncomes.map(row => ({ ...row, analysis: row.analysis ?? demoAnalysisFor("acc-demo-1"), incomeDate: shiftDemoDate(row.incomeDate, today), createdAt: shiftDemoDate(row.createdAt, today) })), ...previous.incomes],
        budgets: baseBudgets.map(row => ({ ...row, monthStart: shiftDemoDate(row.monthStart, today) })),
      },
    };
  }
  return seedCache.seed;
}
