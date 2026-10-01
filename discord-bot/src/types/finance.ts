// Domain types — re-exported from the web's single source of truth
// (@shared alias → ../src, see tsconfig.json). The bot must never
// redefine these: both sides share one definition.

export type {
  Budget,
  BudgetInput,
  BudgetSummary,
  Expense,
  ExpenseInput,
  ExpenseSource,
  ExpenseStatus,
  FinancialSettings,
  Income,
  IncomeInput,
  Profile,
  RecurringBill,
  SafeToSpendResult,
} from "@shared/types/finance";
