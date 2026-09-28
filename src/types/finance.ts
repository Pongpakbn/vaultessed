// Domain types for the personal finance dashboard (frontend + mock data stage).

export type ExpenseStatus = "pending" | "confirmed" | "cancelled";

export type ExpenseSource = "web" | "discord_text" | "discord_receipt";

export type Expense = {
  id: string;
  userId: string;
  amount: number;
  merchantName: string | null;
  /** ISO date (YYYY-MM-DD) */
  expenseDate: string;
  category: string;
  paymentMethod: string | null;
  source: ExpenseSource;
  status: ExpenseStatus;
  note: string | null;
  /** ISO datetime */
  createdAt: string;
};

export type Income = {
  id: string;
  userId: string;
  amount: number;
  /** ISO date (YYYY-MM-DD) */
  incomeDate: string;
  incomeType: string;
  source: string;
  note: string | null;
  /** ISO datetime */
  createdAt: string;
};

export type RecurringBill = {
  id: string;
  userId: string;
  name: string;
  amount: number;
  /** Day of month, 1-31 */
  dueDay: number;
  category: string;
  isActive: boolean;
};

export type Budget = {
  id: string;
  userId: string;
  category: string;
  /** First day of the budget month (YYYY-MM-01) */
  monthStart: string;
  amount: number;
};

export type Profile = {
  id: string;
  displayName: string;
  currency: string;
  /** Opening balance the user set — all balance math starts here. */
  startingBalance: number;
};

/** Payload for creating/updating an expense — id/userId/createdAt are generated. */
export type ExpenseInput = Omit<Expense, "id" | "userId" | "createdAt">;

/** Payload for creating/updating an income. */
export type IncomeInput = Omit<Income, "id" | "userId" | "createdAt">;

/** Payload for creating/updating a recurring bill. */
export type BillInput = Omit<RecurringBill, "id" | "userId">;

/** Payload for creating/updating a budget. */
export type BudgetInput = Omit<Budget, "id" | "userId">;
