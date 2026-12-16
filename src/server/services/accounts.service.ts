import type { AccountDetailsIn, TransferIn } from "../../domain/schemas/accounts";
import type { Scope } from "../db/user-scope";
import * as repo from "../repositories/accounts.repo";

/** Accounts, transfers, per-entry analysis, refunds and category rules; each call is one transaction as the signed-in user. */
export function createAccountsService(scope: Scope) {
  return {
    listAccounts: (u: string) => scope(u, (tx) => repo.listAccounts(tx, u)),
    createAccount: (u: string, d: AccountDetailsIn) => scope(u, (tx) => repo.createAccount(tx, u, d)),
    updateAccount: (u: string, id: string, d: AccountDetailsIn) => scope(u, (tx) => repo.updateAccount(tx, u, id, d)),
    setOpeningBalance: (u: string, id: string, balance: number | null, date: string | null) => scope(u, (tx) => repo.setOpeningBalance(tx, u, id, balance, date)),
    restoreAccount: (u: string, id: string) => scope(u, (tx) => repo.restoreAccount(tx, u, id)),
    removeAccount: (u: string, id: string) => scope(u, (tx) => repo.removeAccount(tx, id)),
    setDefaultAccount: (u: string, id: string) => scope(u, (tx) => repo.setDefaultAccount(tx, id)),

    listTransfers: (u: string) => scope(u, (tx) => repo.listTransfers(tx, u)),
    recordTransfer: (u: string, t: TransferIn) => scope(u, (tx) => repo.recordTransfer(tx, t)),
    linkTransferLeg: (u: string, transferId: string, direction: string, recordId: string) => scope(u, (tx) => repo.linkTransferLeg(tx, transferId, direction, recordId)),
    removeTransfer: (u: string, id: string) => scope(u, (tx) => repo.removeTransfer(tx, id)),
    linkTransferPairs: (u: string, pairs: Parameters<typeof repo.linkTransferPairs>[1]) => scope(u, (tx) => repo.linkTransferPairs(tx, pairs)),
    dismissTransferMatch: (u: string, expenseId: string | null, incomeId: string | null) => scope(u, (tx) => repo.dismissTransferMatch(tx, expenseId, incomeId)),
    clearTransferDismissals: (u: string) => scope(u, (tx) => repo.clearTransferDismissals(tx)),
    transferMatchData: (u: string) => scope(u, (tx) => repo.transferMatchData(tx, u)),

    saveAnalysis: (u: string, direction: string, id: string, category: string | null, accountId: string | null, balanceTreatment: string | null) => scope(u, (tx) => repo.saveAnalysis(tx, direction, id, category, accountId, balanceTreatment)),
    bulkSetAccount: (u: string, direction: string, ids: string[], accountId: string | null) => scope(u, (tx) => repo.bulkSetAccount(tx, direction, ids, accountId)),
    bulkCategorize: (u: string, direction: string, ids: string[], category: string, remember: boolean) => scope(u, (tx) => repo.bulkCategorize(tx, direction, ids, category, remember)),
    recordRefund: (u: string, input: Parameters<typeof repo.recordRefund>[1]) => scope(u, (tx) => repo.recordRefund(tx, input)),
    clearRefundLink: (u: string, incomeId: string) => scope(u, (tx) => repo.clearRefundLink(tx, incomeId)),
    listCategoryRules: (u: string) => scope(u, (tx) => repo.listCategoryRules(tx, u)),
    removeCategoryRule: (u: string, id: string) => scope(u, (tx) => repo.removeCategoryRule(tx, id)),
  };
}
export type AccountsService = ReturnType<typeof createAccountsService>;
