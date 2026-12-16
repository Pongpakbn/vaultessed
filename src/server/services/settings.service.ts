import { fallbackProfile } from "../../domain/profile";
import type { BalanceIn, PreferencesIn, SettingsIn } from "../../domain/schemas/settings";
import type { BudgetChange, BudgetCreate } from "../../domain/schemas/budgets";
import type { BalanceSource } from "../../types/finance";
import type { Scope } from "../db/user-scope";
import * as dashboard from "../repositories/dashboard.repo";
import * as budgets from "../repositories/budgets.repo";
import * as repo from "../repositories/settings.repo";

/** Budgets, financial settings and the profile; each call is one transaction as the signed-in user. */
export function createSettingsService(scope: Scope) {
  return {
    listBudgets: (u: string, month: string) => scope(u, (tx) => budgets.listBudgets(tx, u, month)),
    createBudget: (u: string, input: BudgetCreate) => scope(u, (tx) => budgets.createBudget(tx, u, input)),
    updateBudget: (u: string, id: string, patch: BudgetChange) => scope(u, (tx) => budgets.updateBudget(tx, u, id, patch)),
    deleteBudget: (u: string, id: string) => scope(u, (tx) => budgets.deleteBudget(tx, u, id)),
    copyBudgets: (u: string, month: string) => scope(u, (tx) => budgets.copyPreviousMonth(tx, month)),

    getSettings: (u: string) => scope(u, (tx) => repo.getSettings(tx, u)),
    saveSettings: (u: string, input: SettingsIn) => scope(u, (tx) => repo.upsertSettings(tx, u, input)),
    savePreferences: (u: string, input: PreferencesIn) => scope(u, (tx) => repo.updatePreferences(tx, u, input)),
    saveBalance: (u: string, input: BalanceIn) => scope(u, (tx) => repo.updateBalance(tx, u, input)),
    saveBalanceSource: (u: string, source: BalanceSource) => scope(u, (tx) => repo.updateBalanceSource(tx, u, source)),

    snapshot: (u: string, month: string) => scope(u, (tx) => dashboard.snapshotInputs(tx, u, month, new Date())),

    getProfile: (u: string) => scope(u, (tx) => repo.getProfile(tx, u)),
    ensureProfile: (user: { id: string; email?: string; displayName?: string }) => scope(user.id, async (tx) => (await repo.getProfile(tx, user.id)) ?? repo.ensureProfile(tx, user.id, fallbackProfile(user).displayName)),
    updateProfile: (u: string, displayName: string) => scope(u, (tx) => repo.updateProfile(tx, u, displayName)),
  };
}
export type SettingsService = ReturnType<typeof createSettingsService>;
