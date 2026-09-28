"use client";

// Central in-memory finance state shared across all pages.
//
// When Supabase credentials are configured (.env.local), data is loaded
// from the database on mount and every mutation is written through to
// it — updates and deletes are applied optimistically, inserts resolve
// with the stored row. Without credentials (or when a request fails)
// the app falls back to the seeded mock data so it always works.

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type {
  Budget,
  Expense,
  ExpenseStatus,
  Income,
  Profile,
  RecurringBill,
} from "@/types/finance";
import {
  MOCK_USER_ID,
  mockBudgets,
  mockExpenses,
  mockIncomes,
  mockProfile,
  mockRecurringBills,
} from "@/lib/mock-data";
import {
  createExpense,
  deleteExpenseRow,
  fetchExpenses,
  updateExpenseRow,
} from "@/lib/expense-repository";
import {
  createIncome,
  deleteIncomeRow,
  fetchIncomes,
  updateIncomeRow,
} from "@/lib/income-repository";
import {
  createBill,
  deleteBillRow,
  fetchBills,
  updateBillRow,
} from "@/lib/bill-repository";
import {
  createBudget,
  deleteBudgetRow,
  fetchBudgets,
  updateBudgetRow,
} from "@/lib/budget-repository";
import { fetchProfile, updateProfileRow } from "@/lib/profile-repository";
import { describeError, isSupabaseConfigured } from "@/lib/supabase-client";

/** Input shape for creating items — id/userId/createdAt are generated. */
type NewExpense = Omit<Expense, "id" | "userId" | "createdAt">;
type NewIncome = Omit<Income, "id" | "userId" | "createdAt">;
type NewBill = Omit<RecurringBill, "id" | "userId">;
type NewBudget = Omit<Budget, "id" | "userId">;

type FinanceContextValue = {
  profile: Profile;
  expenses: Expense[];
  incomes: Income[];
  bills: RecurringBill[];
  budgets: Budget[];

  addExpense: (expense: NewExpense) => void;
  updateExpense: (id: string, changes: Partial<NewExpense>) => void;
  setExpenseStatus: (id: string, status: ExpenseStatus) => void;
  deleteExpense: (id: string) => void;

  addIncome: (income: NewIncome) => void;
  updateIncome: (id: string, changes: Partial<NewIncome>) => void;
  deleteIncome: (id: string) => void;

  addBill: (bill: NewBill) => void;
  updateBill: (id: string, changes: Partial<NewBill>) => void;
  deleteBill: (id: string) => void;

  addBudget: (budget: NewBudget) => void;
  updateBudget: (id: string, changes: Partial<NewBudget>) => void;
  deleteBudget: (id: string) => void;

  updateProfile: (changes: Partial<Profile>) => void;
};

const FinanceContext = createContext<FinanceContextValue | null>(null);

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Fire-and-forget write with a Thai error log. */
function writeThrough(label: string, run: Promise<unknown>): void {
  void run.catch((error) =>
    console.error(`[supabase] ${label}:`, describeError(error))
  );
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  // Without Supabase credentials the app starts from the mock dataset
  // (offline demo mode). With credentials the database is the single
  // source of truth: lists start empty and fill from the first fetch —
  // an empty database simply shows the app's empty states.
  const remote = isSupabaseConfigured;
  const [profile, setProfile] = useState(mockProfile);
  const [expenses, setExpenses] = useState<Expense[]>(remote ? [] : mockExpenses);
  const [incomes, setIncomes] = useState<Income[]>(remote ? [] : mockIncomes);
  const [bills, setBills] = useState<RecurringBill[]>(
    remote ? [] : mockRecurringBills
  );
  const [budgets, setBudgets] = useState<Budget[]>(remote ? [] : mockBudgets);

  useEffect(() => {
    if (!remote) return;
    let cancelled = false;

    const load = async () => {
      const [expenseRows, incomeRows, billRows, budgetRows, profileRow] =
        await Promise.allSettled([
          fetchExpenses(),
          fetchIncomes(),
          fetchBills(),
          fetchBudgets(),
          fetchProfile(),
        ]);
      if (cancelled) return;

      const apply = <T,>(
        result: PromiseSettledResult<T>,
        set: (value: T) => void,
        label: string
      ) => {
        if (result.status === "fulfilled") {
          set(result.value);
        } else {
          console.warn(
            `[supabase] โหลด${label}ไม่สำเร็จ (แสดงเป็นรายการว่าง):`,
            describeError(result.reason)
          );
        }
      };

      apply(expenseRows, setExpenses, "รายจ่าย");
      apply(incomeRows, setIncomes, "รายรับ");
      apply(billRows, setBills, "บิลประจำ");
      apply(budgetRows, setBudgets, "งบประมาณ");
      if (profileRow.status === "fulfilled" && profileRow.value) {
        setProfile(profileRow.value);
      } else if (profileRow.status === "rejected") {
        console.warn(
          "[supabase] โหลดโปรไฟล์ไม่สำเร็จ:",
          describeError(profileRow.reason)
        );
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [remote]);

  const value = useMemo<FinanceContextValue>(
    () => ({
      profile,
      expenses,
      incomes,
      bills,
      budgets,

      addExpense: (expense) => {
        if (remote) {
          writeThrough(
            "เพิ่มรายจ่ายไม่สำเร็จ",
            createExpense(expense).then((created) =>
              setExpenses((prev) => [created, ...prev])
            )
          );
          return;
        }
        setExpenses((prev) => [
          {
            ...expense,
            id: newId("exp"),
            userId: MOCK_USER_ID,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      },
      updateExpense: (id, changes) => {
        setExpenses((prev) =>
          prev.map((e) => (e.id === id ? { ...e, ...changes } : e))
        );
        if (remote) writeThrough("แก้ไขรายจ่ายไม่สำเร็จ", updateExpenseRow(id, changes));
      },
      setExpenseStatus: (id, status) => {
        setExpenses((prev) =>
          prev.map((e) => (e.id === id ? { ...e, status } : e))
        );
        if (remote)
          writeThrough("เปลี่ยนสถานะไม่สำเร็จ", updateExpenseRow(id, { status }));
      },
      deleteExpense: (id) => {
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        if (remote) writeThrough("ลบรายจ่ายไม่สำเร็จ", deleteExpenseRow(id));
      },

      addIncome: (income) => {
        if (remote) {
          writeThrough(
            "เพิ่มรายรับไม่สำเร็จ",
            createIncome(income).then((created) =>
              setIncomes((prev) => [created, ...prev])
            )
          );
          return;
        }
        setIncomes((prev) => [
          {
            ...income,
            id: newId("inc"),
            userId: MOCK_USER_ID,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      },
      updateIncome: (id, changes) => {
        setIncomes((prev) =>
          prev.map((i) => (i.id === id ? { ...i, ...changes } : i))
        );
        if (remote) writeThrough("แก้ไขรายรับไม่สำเร็จ", updateIncomeRow(id, changes));
      },
      deleteIncome: (id) => {
        setIncomes((prev) => prev.filter((i) => i.id !== id));
        if (remote) writeThrough("ลบรายรับไม่สำเร็จ", deleteIncomeRow(id));
      },

      addBill: (bill) => {
        if (remote) {
          writeThrough(
            "เพิ่มบิลไม่สำเร็จ",
            createBill(bill).then((created) =>
              setBills((prev) => [created, ...prev])
            )
          );
          return;
        }
        setBills((prev) => [
          { ...bill, id: newId("bill"), userId: MOCK_USER_ID },
          ...prev,
        ]);
      },
      updateBill: (id, changes) => {
        setBills((prev) =>
          prev.map((b) => (b.id === id ? { ...b, ...changes } : b))
        );
        if (remote) writeThrough("แก้ไขบิลไม่สำเร็จ", updateBillRow(id, changes));
      },
      deleteBill: (id) => {
        setBills((prev) => prev.filter((b) => b.id !== id));
        if (remote) writeThrough("ลบบิลไม่สำเร็จ", deleteBillRow(id));
      },

      addBudget: (budget) => {
        if (remote) {
          writeThrough(
            "เพิ่มงบประมาณไม่สำเร็จ",
            createBudget(budget).then((created) =>
              setBudgets((prev) => [created, ...prev])
            )
          );
          return;
        }
        setBudgets((prev) => [
          { ...budget, id: newId("budget"), userId: MOCK_USER_ID },
          ...prev,
        ]);
      },
      updateBudget: (id, changes) => {
        setBudgets((prev) =>
          prev.map((b) => (b.id === id ? { ...b, ...changes } : b))
        );
        if (remote)
          writeThrough("แก้ไขงบประมาณไม่สำเร็จ", updateBudgetRow(id, changes));
      },
      deleteBudget: (id) => {
        setBudgets((prev) => prev.filter((b) => b.id !== id));
        if (remote) writeThrough("ลบงบประมาณไม่สำเร็จ", deleteBudgetRow(id));
      },

      updateProfile: (changes) => {
        setProfile((prev) => ({ ...prev, ...changes }));
        if (remote) writeThrough("บันทึกโปรไฟล์ไม่สำเร็จ", updateProfileRow(changes));
      },
    }),
    [profile, expenses, incomes, bills, budgets, remote]
  );

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error("useFinance must be used within a FinanceProvider");
  }
  return context;
}
