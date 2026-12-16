import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import {
  billInputSchema, billPatchSchema, billPaymentInputSchema, billPaymentSchema, billSchema, expenseSchema, installmentLinkSchema, installmentPlanInputSchema,
  installmentReconcileSchema, installmentStateSchema, paymentCandidatesQuerySchema,
} from "../../domain/schemas/bills";
import { errorSchema, uuidParamSchema } from "../../domain/schemas/common";
import { requireAuth, type AuthEnv, type VerifyAuth } from "../middleware/auth";
import { validationHook } from "../middleware/error-handler";
import type { BillsService } from "../services/bills.service";

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(errorSchema) });
const common = { 400: err("Invalid input"), 401: err("Not signed in"), 503: err("Database unavailable or a migration is missing") } as const;
const body = <T extends z.ZodType>(schema: T) => ({ required: true as const, content: json(schema) });
const done = { 204: { description: "Done" }, ...common } as const;
const router = (verify: VerifyAuth) => { const r = new OpenAPIHono<AuthEnv>({ defaultHook: validationHook }); r.use("*", requireAuth(verify)); return r; };

const B = ["bills"];
const list = createRoute({ method: "get", path: "/", tags: B, summary: "List recurring bills", responses: { 200: { description: "By due day, then name", content: json(z.array(billSchema)) }, ...common } });
const create = createRoute({ method: "post", path: "/", tags: B, summary: "Add a recurring bill", request: { body: body(billInputSchema) }, responses: { 201: { description: "Created", content: json(billSchema) }, ...common } });
const update = createRoute({ method: "patch", path: "/{id}", tags: B, summary: "Change a bill", request: { params: uuidParamSchema, body: body(billPatchSchema) }, responses: { 200: { description: "Updated (null when nothing changed)", content: json(billSchema.nullable()) }, ...common, 404: err("Not found") } });
const remove = createRoute({ method: "delete", path: "/{id}", tags: B, summary: "Delete a bill", request: { params: uuidParamSchema }, responses: { ...done, 404: err("Not found") } });
const pay = createRoute({ method: "post", path: "/{id}/payments", tags: B, summary: "Record that an occurrence was paid", request: { params: uuidParamSchema, body: body(billPaymentInputSchema) }, responses: { 201: { description: "The expense that paid it", content: json(expenseSchema) }, ...common } });
const payments = createRoute({ method: "get", path: "/{id}/payments", tags: B, summary: "A bill's recorded payments", request: { params: uuidParamSchema, query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(24) }) }, responses: { 200: { description: "Newest first", content: json(z.array(billPaymentSchema)) }, ...common } });
const candidates = createRoute({ method: "get", path: "/{id}/payment-candidates", tags: B, summary: "Expenses that could be this occurrence's payment", request: { params: uuidParamSchema, query: paymentCandidatesQuerySchema }, responses: { 200: { description: "Newest first", content: json(z.array(expenseSchema)) }, ...common } });

export function createBillsRoutes(s: BillsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(list, async (c) => c.json(await s.listBills(c.get("user").id), 200))
    .openapi(create, async (c) => c.json(await s.createBill(c.get("user").id, c.req.valid("json")), 201))
    .openapi(update, async (c) => c.json(await s.updateBill(c.get("user").id, c.req.valid("param").id, c.req.valid("json")), 200))
    .openapi(remove, async (c) => { await s.deleteBill(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); })
    .openapi(pay, async (c) => c.json(await s.recordPayment(c.get("user").id, c.req.valid("param").id, c.req.valid("json")), 201))
    .openapi(payments, async (c) => c.json(await s.payments(c.get("user").id, c.req.valid("param").id, c.req.valid("query").limit), 200))
    .openapi(candidates, async (c) => { const q = c.req.valid("query"); return c.json(await s.paymentCandidates(c.get("user").id, c.req.valid("param").id, q.dueDate, { accountId: q.accountId, cardAccountId: q.cardAccountId }), 200); });
}

const I = ["installments"];
const state = createRoute({ method: "get", path: "/", tags: I, summary: "Installment plans and the payments linked to them", responses: { 200: { description: "State", content: json(installmentStateSchema) }, ...common } });
const savePlan = createRoute({ method: "post", path: "/plans", tags: I, summary: "Create a plan, or change one when `id` is set", request: { body: body(installmentPlanInputSchema) }, responses: done });
const link = createRoute({ method: "post", path: "/payments", tags: I, summary: "Link an expense as a term's payment", request: { body: body(installmentLinkSchema) }, responses: done });
const reconcile = createRoute({ method: "post", path: "/payments/reconcile", tags: I, summary: "Link a payment whose amount differs from the term", request: { body: body(installmentReconcileSchema) }, responses: done });
const unlink = createRoute({ method: "delete", path: "/payments/{id}", tags: I, summary: "Unlink a term's payment", request: { params: uuidParamSchema }, responses: done });

export function createInstallmentsRoutes(s: BillsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(state, async (c) => c.json(await s.installmentState(c.get("user").id), 200))
    .openapi(savePlan, async (c) => { await s.savePlan(c.get("user").id, c.req.valid("json")); return c.body(null, 204); })
    .openapi(link, async (c) => { const b = c.req.valid("json"); await s.linkPayment(c.get("user").id, b.planId, b.dueDate, b.expenseId); return c.body(null, 204); })
    .openapi(reconcile, async (c) => { const b = c.req.valid("json"); await s.reconcilePayment(c.get("user").id, b.planId, b.dueDate, b.expenseId, b.expectedAmount, b.actualAmount); return c.body(null, 204); })
    .openapi(unlink, async (c) => { await s.unlinkPayment(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}
