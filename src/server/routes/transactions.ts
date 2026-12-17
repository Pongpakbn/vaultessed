import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema, isoDateSchema, uuidParamSchema } from "../../domain/schemas/common";
import {
  duplicateCandidateSchema, expenseInputSchema, expensePatchSchema, expenseSchema, expenseScopeSchema, incomeInputSchema, incomePatchSchema, incomeSchema,
  statementDuplicatesQuerySchema, statementDuplicatesSchema, statementImportResultSchema, statementImportSchema, transactionAmountSchema,
} from "../../domain/schemas/transactions";
import { requireAuth, type AuthEnv, type VerifyAuth } from "../middleware/auth";
import { validationHook } from "../middleware/error-handler";
import type { TransactionsService } from "../services/transactions.service";

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(errorSchema) });
const common = { 400: err("Invalid input"), 401: err("Not signed in"), 503: err("Database unavailable or a migration is missing") } as const;
const body = <T extends z.ZodType>(schema: T) => ({ required: true as const, content: json(schema) });

const listExpenses = createRoute({ method: "get", path: "/", tags: ["expenses"], summary: "List expenses with their analysis", request: { query: z.object({ scope: expenseScopeSchema.optional(), from: isoDateSchema.optional(), to: isoDateSchema.optional() }) }, responses: { 200: { description: "Newest first", content: json(z.array(expenseSchema)) }, ...common } });
const duplicatesRoute = createRoute({ method: "get", path: "/duplicates", tags: ["expenses"], summary: "Expenses with the same date and amount", request: { query: z.object({ amount: z.coerce.number().pipe(transactionAmountSchema), date: isoDateSchema, excludeId: z.uuid().optional() }) }, responses: { 200: { description: "Possible duplicates", content: json(z.array(expenseSchema)) }, ...common } });
const createExpense = createRoute({ method: "post", path: "/", tags: ["expenses"], summary: "Record an expense", request: { body: body(expenseInputSchema) }, responses: { 201: { description: "Created", content: json(expenseSchema) }, ...common } });
const updateExpense = createRoute({ method: "patch", path: "/{id}", tags: ["expenses"], summary: "Change an expense", request: { params: uuidParamSchema, body: body(expensePatchSchema) }, responses: { 200: { description: "Updated (null when nothing changed)", content: json(expenseSchema.nullable()) }, ...common, 404: err("Not found") } });
const deleteExpense = createRoute({ method: "delete", path: "/{id}", tags: ["expenses"], summary: "Delete an expense", request: { params: uuidParamSchema }, responses: { 204: { description: "Deleted" }, ...common, 404: err("Not found") } });

const listIncomes = createRoute({ method: "get", path: "/", tags: ["incomes"], summary: "List incomes with their analysis", request: { query: z.object({ month: z.string().regex(/^\d{4}-\d{2}-01$/).optional(), from: isoDateSchema.optional(), to: isoDateSchema.optional() }) }, responses: { 200: { description: "Newest first", content: json(z.array(incomeSchema)) }, ...common } });
const createIncome = createRoute({ method: "post", path: "/", tags: ["incomes"], summary: "Record an income", request: { body: body(incomeInputSchema) }, responses: { 201: { description: "Created", content: json(incomeSchema) }, ...common } });
const updateIncome = createRoute({ method: "patch", path: "/{id}", tags: ["incomes"], summary: "Change an income", request: { params: uuidParamSchema, body: body(incomePatchSchema) }, responses: { 200: { description: "Updated (null when nothing changed)", content: json(incomeSchema.nullable()) }, ...common, 404: err("Not found") } });
const deleteIncome = createRoute({ method: "delete", path: "/{id}", tags: ["incomes"], summary: "Delete an income", request: { params: uuidParamSchema }, responses: { 204: { description: "Deleted" }, ...common, 404: err("Not found") } });

const importRoute = createRoute({ method: "post", path: "/import", tags: ["statements"], summary: "Save a bank statement in one atomic request", request: { body: body(statementImportSchema) }, responses: { 200: { description: "Per-row outcome", content: json(statementImportResultSchema) }, ...common } });
const statementDuplicatesRoute = createRoute({ method: "post", path: "/duplicates", tags: ["statements"], summary: "Possible duplicates for statement rows", request: { body: body(statementDuplicatesQuerySchema) }, responses: { 200: { description: "Candidates by row key", content: json(statementDuplicatesSchema) }, ...common } });

const router = () => new OpenAPIHono<AuthEnv>({ defaultHook: validationHook });

export function createExpensesRoutes(service: TransactionsService, verify: VerifyAuth) {
  const r = router();
  r.use("*", requireAuth(verify));
  return r
    .openapi(listExpenses, async (c) => {
      const q = c.req.valid("query");
      const filter = q.from && q.to ? { from: q.from, to: q.to } : { scope: q.scope ?? "all" };
      return c.json(await service.listExpenses(c.get("user").id, filter), 200);
    })
    .openapi(duplicatesRoute, async (c) => { const q = c.req.valid("query"); return c.json(await service.expenseDuplicates(c.get("user").id, q.amount, q.date, q.excludeId), 200); })
    .openapi(createExpense, async (c) => c.json(await service.createExpense(c.get("user").id, c.req.valid("json")), 201))
    .openapi(updateExpense, async (c) => c.json(await service.updateExpense(c.get("user").id, c.req.valid("param").id, c.req.valid("json")), 200))
    .openapi(deleteExpense, async (c) => { await service.deleteExpense(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}

export function createIncomesRoutes(service: TransactionsService, verify: VerifyAuth) {
  const r = router();
  r.use("*", requireAuth(verify));
  return r
    .openapi(listIncomes, async (c) => {
      const q = c.req.valid("query");
      return c.json(await service.listIncomes(c.get("user").id, q.month, q.from && q.to ? { from: q.from, to: q.to } : undefined), 200);
    })
    .openapi(createIncome, async (c) => c.json(await service.createIncome(c.get("user").id, c.req.valid("json")), 201))
    .openapi(updateIncome, async (c) => c.json(await service.updateIncome(c.get("user").id, c.req.valid("param").id, c.req.valid("json")), 200))
    .openapi(deleteIncome, async (c) => { await service.deleteIncome(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}

export function createStatementsRoutes(service: TransactionsService, verify: VerifyAuth) {
  const r = router();
  r.use("*", requireAuth(verify));
  return r
    .openapi(importRoute, async (c) => c.json({ results: await service.importStatement(c.get("user").id, c.req.valid("json")) }, 200))
    .openapi(statementDuplicatesRoute, async (c) => { const b = c.req.valid("json"); return c.json(await service.statementDuplicates(c.get("user").id, b.fingerprint, b.bank, b.rows), 200); });
}

export { duplicateCandidateSchema };
