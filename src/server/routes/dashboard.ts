import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema } from "../../domain/schemas/common";
import { accountSchema, transferSchema } from "../../domain/schemas/accounts";
import { billSchema, installmentStateSchema } from "../../domain/schemas/bills";
import { budgetMonthQuerySchema } from "../../domain/schemas/budgets";
import { settingsSchema } from "../../domain/schemas/settings";
import { expenseSchema, incomeSchema } from "../../domain/schemas/transactions";
import { requireAuth, type AuthEnv, type VerifyAuth } from "../middleware/auth";
import { validationHook } from "../middleware/error-handler";
import type { SettingsService } from "../services/settings.service";

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(errorSchema) });

const snapshotSchema = z.object({
  from: z.string(),
  settings: settingsSchema.nullable(),
  accounts: z.array(accountSchema),
  transfers: z.array(transferSchema),
  expenses: z.array(expenseSchema),
  incomes: z.array(incomeSchema),
  bills: z.array(billSchema),
  installments: installmentStateSchema,
});

const snapshot = createRoute({
  method: "get", path: "/snapshot", tags: ["dashboard"], summary: "Everything one dashboard load needs",
  description: "The month's rows plus the window Safe-to-Spend needs (12 months, the stated-balance day, the oldest opening balance), read in one transaction. The client works the numbers out with the same pure code the tests use.",
  request: { query: budgetMonthQuerySchema },
  responses: { 200: { description: "Snapshot inputs", content: json(snapshotSchema) }, 400: err("Invalid month"), 401: err("Not signed in"), 503: err("Database unavailable or a migration is missing") },
});

export function createDashboardRoutes(s: SettingsService, verify: VerifyAuth) {
  const router = new OpenAPIHono<AuthEnv>({ defaultHook: validationHook });
  router.use("*", requireAuth(verify));
  return router.openapi(snapshot, async (c) => c.json(await s.snapshot(c.get("user").id, c.req.valid("query").month), 200));
}
