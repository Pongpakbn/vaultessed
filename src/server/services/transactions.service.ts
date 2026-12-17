import type { ExpenseChange, ExpenseCreate, IncomeChange, IncomeCreate, StatementImport } from "../../domain/schemas/transactions";
import type { Scope } from "../db/user-scope";
import * as repo from "../repositories/transactions.repo";
import { importStatement, statementDuplicates } from "../repositories/statements.repo";

/** Expenses, incomes and statement import. Each call is one transaction as the signed-in user. */
export function createTransactionsService(scope: Scope) {
  return {
    listExpenses: (u: string, filter: repo.ExpenseFilter) => scope(u, (tx) => repo.listExpenses(tx, u, filter)),
    createExpense: (u: string, input: ExpenseCreate) => scope(u, (tx) => repo.createExpense(tx, u, input)),
    updateExpense: (u: string, id: string, patch: ExpenseChange) => scope(u, (tx) => repo.updateExpense(tx, u, id, patch)),
    deleteExpense: (u: string, id: string) => scope(u, (tx) => repo.deleteExpense(tx, u, id)),
    expenseDuplicates: (u: string, amount: number, date: string, excludeId?: string) => scope(u, (tx) => repo.expenseDuplicates(tx, u, amount, date, excludeId)),

    listIncomes: (u: string, monthStart?: string, range?: { from: string; to: string }) => scope(u, (tx) => repo.listIncomes(tx, u, monthStart, range?.from, range?.to)),
    createIncome: (u: string, input: IncomeCreate) => scope(u, (tx) => repo.createIncome(tx, u, input)),
    updateIncome: (u: string, id: string, patch: IncomeChange) => scope(u, (tx) => repo.updateIncome(tx, u, id, patch)),
    deleteIncome: (u: string, id: string) => scope(u, (tx) => repo.deleteIncome(tx, u, id)),

    importStatement: (u: string, input: StatementImport) => scope(u, (tx) => importStatement(tx, u, input)),
    statementDuplicates: (u: string, fingerprint: string, bank: StatementImport["bank"], rows: { key: string; date: string; amount: number; direction: string }[]) =>
      scope(u, (tx) => statementDuplicates(tx, u, fingerprint, bank, rows)),
  };
}

export type TransactionsService = ReturnType<typeof createTransactionsService>;
