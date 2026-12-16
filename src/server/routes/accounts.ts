import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import {
  accountDetailsSchema, accountSchema, analysisInputSchema, bulkAccountSchema, bulkCategorySchema, categoryRuleSchema, countSchema, directionSchema, dismissSchema,
  matchDataSchema, openingBalanceSchema, refundSchema, removeAccountResultSchema, transferInputSchema, transferLegSchema, transferPairsSchema, transferSchema,
} from "../../domain/schemas/accounts";
import { errorSchema, uuidParamSchema } from "../../domain/schemas/common";
import { requireAuth, type AuthEnv, type VerifyAuth } from "../middleware/auth";
import { validationHook } from "../middleware/error-handler";
import type { AccountsService } from "../services/accounts.service";

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(errorSchema) });
const common = { 400: err("Invalid input"), 401: err("Not signed in"), 503: err("Database unavailable or a migration is missing") } as const;
const body = <T extends z.ZodType>(schema: T) => ({ required: true as const, content: json(schema) });
const ok = { 204: { description: "Done" }, ...common } as const;
const router = (verify: VerifyAuth) => { const r = new OpenAPIHono<AuthEnv>({ defaultHook: validationHook }); r.use("*", requireAuth(verify)); return r; };
const idParam = uuidParamSchema;
const directionParams = z.object({ direction: directionSchema, id: z.uuid() });

// ---------- /accounts ----------
const A = ["accounts"];
const list = createRoute({ method: "get", path: "/", tags: A, summary: "List accounts", responses: { 200: { description: "Accounts", content: json(z.array(accountSchema)) }, ...common } });
const create = createRoute({ method: "post", path: "/", tags: A, summary: "Add an account", request: { body: body(accountDetailsSchema) }, responses: { 201: { description: "Created" }, ...common, 409: err("Name already used") } });
const update = createRoute({ method: "patch", path: "/{id}", tags: A, summary: "Edit an account", request: { params: idParam, body: body(accountDetailsSchema) }, responses: { ...ok, 404: err("Not found"), 409: err("Name already used") } });
const opening = createRoute({ method: "put", path: "/{id}/opening-balance", tags: A, summary: "Set or clear the balance as of a date", request: { params: idParam, body: body(openingBalanceSchema) }, responses: { ...ok, 404: err("Not found") } });
const remove = createRoute({ method: "delete", path: "/{id}", tags: A, summary: "Delete an unused account, or hide one with history", request: { params: idParam }, responses: { 200: { description: "What happened", content: json(removeAccountResultSchema) }, ...common } });
const restore = createRoute({ method: "post", path: "/{id}/restore", tags: A, summary: "Show a hidden account again", request: { params: idParam }, responses: { ...ok, 404: err("Not found") } });
const makeDefault = createRoute({ method: "post", path: "/{id}/default", tags: A, summary: "Use as the default account", request: { params: idParam }, responses: ok });

export function createAccountsRoutes(s: AccountsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(list, async (c) => c.json(await s.listAccounts(c.get("user").id), 200))
    .openapi(create, async (c) => { await s.createAccount(c.get("user").id, c.req.valid("json")); return c.body(null, 201); })
    .openapi(update, async (c) => { await s.updateAccount(c.get("user").id, c.req.valid("param").id, c.req.valid("json")); return c.body(null, 204); })
    .openapi(opening, async (c) => { const b = c.req.valid("json"); await s.setOpeningBalance(c.get("user").id, c.req.valid("param").id, b.balance, b.date); return c.body(null, 204); })
    .openapi(remove, async (c) => c.json({ result: await s.removeAccount(c.get("user").id, c.req.valid("param").id) }, 200))
    .openapi(restore, async (c) => { await s.restoreAccount(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); })
    .openapi(makeDefault, async (c) => { await s.setDefaultAccount(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}

// ---------- /transfers ----------
const T = ["transfers"];
const listT = createRoute({ method: "get", path: "/", tags: T, summary: "List transfers between accounts", responses: { 200: { description: "Newest first", content: json(z.array(transferSchema)) }, ...common } });
const record = createRoute({ method: "post", path: "/", tags: T, summary: "Record a transfer", request: { body: body(transferInputSchema) }, responses: { 201: { description: "Recorded" }, ...common } });
const pairs = createRoute({ method: "post", path: "/pairs", tags: T, summary: "Link every suggested pair or none", request: { body: body(transferPairsSchema) }, responses: { 200: { description: "Pairs linked", content: json(countSchema) }, ...common } });
const matchData = createRoute({ method: "get", path: "/match-data", tags: T, summary: "Data the transfer suggestions need", responses: { 200: { description: "Match data", content: json(matchDataSchema) }, ...common } });
const dismiss = createRoute({ method: "post", path: "/dismissals", tags: T, summary: "Reject a suggested pair", request: { body: body(dismissSchema) }, responses: ok });
const clearDismissals = createRoute({ method: "delete", path: "/dismissals", tags: T, summary: "Forget every rejected suggestion", responses: { 200: { description: "Cleared", content: json(countSchema) }, ...common } });
const leg = createRoute({ method: "post", path: "/{id}/legs", tags: T, summary: "Link an entry as one leg of a transfer", request: { params: idParam, body: body(transferLegSchema) }, responses: ok });
const removeT = createRoute({ method: "delete", path: "/{id}", tags: T, summary: "Remove a transfer", request: { params: idParam }, responses: ok });

export function createTransfersRoutes(s: AccountsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(listT, async (c) => c.json(await s.listTransfers(c.get("user").id), 200))
    .openapi(record, async (c) => { await s.recordTransfer(c.get("user").id, c.req.valid("json")); return c.body(null, 201); })
    .openapi(pairs, async (c) => c.json({ count: await s.linkTransferPairs(c.get("user").id, c.req.valid("json").pairs) }, 200))
    .openapi(matchData, async (c) => c.json(await s.transferMatchData(c.get("user").id), 200))
    .openapi(dismiss, async (c) => { const b = c.req.valid("json"); await s.dismissTransferMatch(c.get("user").id, b.expenseId, b.incomeId); return c.body(null, 204); })
    .openapi(clearDismissals, async (c) => c.json({ count: await s.clearTransferDismissals(c.get("user").id) }, 200))
    .openapi(leg, async (c) => { const b = c.req.valid("json"); await s.linkTransferLeg(c.get("user").id, c.req.valid("param").id, b.direction, b.recordId); return c.body(null, 204); })
    .openapi(removeT, async (c) => { await s.removeTransfer(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}

// ---------- /transactions (analysis, bulk edits) ----------
const X = ["transactions"];
const analysis = createRoute({ method: "put", path: "/{direction}/{id}/analysis", tags: X, summary: "Set an entry's analysis category, account and balance treatment", request: { params: directionParams, body: body(analysisInputSchema) }, responses: ok });
const bulkAccount = createRoute({ method: "post", path: "/{direction}/bulk-account", tags: X, summary: "Set (or clear) the account of many entries in one transaction", request: { params: z.object({ direction: directionSchema }), body: body(bulkAccountSchema) }, responses: { 200: { description: "Entries changed", content: json(countSchema) }, ...common } });
const bulkCategory = createRoute({ method: "post", path: "/{direction}/bulk-category", tags: X, summary: "Categorise many entries, optionally remembering the rule", request: { params: z.object({ direction: directionSchema }), body: body(bulkCategorySchema) }, responses: { 200: { description: "Entries changed", content: json(countSchema) }, ...common } });

export function createTransactionsAnalysisRoutes(s: AccountsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(analysis, async (c) => { const p = c.req.valid("param"), b = c.req.valid("json"); await s.saveAnalysis(c.get("user").id, p.direction, p.id, b.category, b.accountId, b.balanceTreatment ?? null); return c.body(null, 204); })
    .openapi(bulkAccount, async (c) => { const b = c.req.valid("json"); return c.json({ count: await s.bulkSetAccount(c.get("user").id, c.req.valid("param").direction, b.ids, b.accountId) }, 200); })
    .openapi(bulkCategory, async (c) => { const b = c.req.valid("json"); return c.json({ count: await s.bulkCategorize(c.get("user").id, c.req.valid("param").direction, b.ids, b.category, b.remember) }, 200); });
}

// ---------- /refunds and /category-rules ----------
const recordRefund = createRoute({ method: "post", path: "/", tags: ["refunds"], summary: "Link an income as a refund, or record one", request: { body: body(refundSchema) }, responses: { 201: { description: "Recorded" }, ...common } });
const clearRefund = createRoute({ method: "delete", path: "/{id}", tags: ["refunds"], summary: "Unlink a refund (the id is the income)", request: { params: idParam }, responses: ok });
export function createRefundsRoutes(s: AccountsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(recordRefund, async (c) => { await s.recordRefund(c.get("user").id, c.req.valid("json")); return c.body(null, 201); })
    .openapi(clearRefund, async (c) => { await s.clearRefundLink(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}

const listRules = createRoute({ method: "get", path: "/", tags: ["category-rules"], summary: "List saved category rules", responses: { 200: { description: "Rules", content: json(z.array(categoryRuleSchema)) }, ...common } });
const removeRule = createRoute({ method: "delete", path: "/{id}", tags: ["category-rules"], summary: "Forget a category rule", request: { params: idParam }, responses: ok });
export function createCategoryRulesRoutes(s: AccountsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(listRules, async (c) => c.json(await s.listCategoryRules(c.get("user").id), 200))
    .openapi(removeRule, async (c) => { await s.removeCategoryRule(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}
