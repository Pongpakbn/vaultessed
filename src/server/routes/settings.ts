import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { budgetInputSchema, budgetMonthQuerySchema, budgetPatchSchema, budgetSchema, copyBudgetsSchema } from "../../domain/schemas/budgets";
import { errorSchema, uuidParamSchema } from "../../domain/schemas/common";
import { balanceInputSchema, balanceSourceInputSchema, preferencesInputSchema, profilePatchSchema, profileSchema, settingsInputSchema, settingsSchema } from "../../domain/schemas/settings";
import { requireAuth, type AuthEnv, type VerifyAuth } from "../middleware/auth";
import { validationHook } from "../middleware/error-handler";
import type { SettingsService } from "../services/settings.service";

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const err = (description: string) => ({ description, content: json(errorSchema) });
const common = { 400: err("Invalid input"), 401: err("Not signed in"), 503: err("Database unavailable or a migration is missing") } as const;
const body = <T extends z.ZodType>(schema: T) => ({ required: true as const, content: json(schema) });
const router = (verify: VerifyAuth) => { const r = new OpenAPIHono<AuthEnv>({ defaultHook: validationHook }); r.use("*", requireAuth(verify)); return r; };

// ---------- /budgets ----------
const Bt = ["budgets"];
const list = createRoute({ method: "get", path: "/", tags: Bt, summary: "Budgets of one month", request: { query: budgetMonthQuerySchema }, responses: { 200: { description: "By category", content: json(z.array(budgetSchema)) }, ...common } });
const create = createRoute({ method: "post", path: "/", tags: Bt, summary: "Set a category's budget for a month", request: { body: body(budgetInputSchema) }, responses: { 201: { description: "Created", content: json(budgetSchema) }, ...common, 409: err("Already set for this month") } });
const copy = createRoute({ method: "post", path: "/copy-previous", tags: Bt, summary: "Copy last month's missing categories", request: { body: body(copyBudgetsSchema) }, responses: { 200: { description: "Categories added", content: json(z.object({ count: z.number() })) }, ...common } });
const update = createRoute({ method: "patch", path: "/{id}", tags: Bt, summary: "Change a budget", request: { params: uuidParamSchema, body: body(budgetPatchSchema) }, responses: { 200: { description: "Updated (null when nothing changed)", content: json(budgetSchema.nullable()) }, ...common, 404: err("Not found"), 409: err("Already set for this month") } });
const remove = createRoute({ method: "delete", path: "/{id}", tags: Bt, summary: "Delete a budget", request: { params: uuidParamSchema }, responses: { 204: { description: "Deleted" }, ...common, 404: err("Not found") } });

export function createBudgetsRoutes(s: SettingsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(list, async (c) => c.json(await s.listBudgets(c.get("user").id, c.req.valid("query").month), 200))
    .openapi(create, async (c) => c.json(await s.createBudget(c.get("user").id, c.req.valid("json")), 201))
    .openapi(copy, async (c) => c.json({ count: await s.copyBudgets(c.get("user").id, c.req.valid("json").month) }, 200))
    .openapi(update, async (c) => c.json(await s.updateBudget(c.get("user").id, c.req.valid("param").id, c.req.valid("json")), 200))
    .openapi(remove, async (c) => { await s.deleteBudget(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}

// ---------- /settings ----------
const St = ["settings"];
const get = createRoute({ method: "get", path: "/", tags: St, summary: "The financial settings (null before the first save)", responses: { 200: { description: "Settings", content: json(settingsSchema.nullable()) }, ...common } });
const save = createRoute({ method: "put", path: "/", tags: St, summary: "Create or replace the settings, restating the balance at `balanceAsOf`", request: { body: body(settingsInputSchema) }, responses: { 200: { description: "Saved", content: json(settingsSchema) }, ...common } });
const prefs = createRoute({ method: "patch", path: "/preferences", tags: St, summary: "Change preferences without touching the balance", request: { body: body(preferencesInputSchema) }, responses: { 200: { description: "Saved", content: json(settingsSchema) }, ...common, 404: err("No settings yet") } });
const balance = createRoute({ method: "patch", path: "/balance", tags: St, summary: "Restate the actual balance without touching preferences", request: { body: body(balanceInputSchema) }, responses: { 200: { description: "Saved", content: json(settingsSchema) }, ...common, 404: err("No settings yet") } });
const source = createRoute({ method: "put", path: "/balance-source", tags: St, summary: "Take the balance from the typed figure or from the accounts", request: { body: body(balanceSourceInputSchema) }, responses: { 200: { description: "Saved", content: json(settingsSchema) }, ...common, 404: err("No settings yet") } });

export function createSettingsRoutes(s: SettingsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(get, async (c) => c.json(await s.getSettings(c.get("user").id), 200))
    .openapi(save, async (c) => c.json(await s.saveSettings(c.get("user").id, c.req.valid("json")), 200))
    .openapi(prefs, async (c) => c.json(await s.savePreferences(c.get("user").id, c.req.valid("json")), 200))
    .openapi(balance, async (c) => c.json(await s.saveBalance(c.get("user").id, c.req.valid("json")), 200))
    .openapi(source, async (c) => c.json(await s.saveBalanceSource(c.get("user").id, c.req.valid("json").source), 200));
}

// ---------- /profile ----------
const Pt = ["profile"];
const getP = createRoute({ method: "get", path: "/", tags: Pt, summary: "The signed-in user's profile (null when missing)", responses: { 200: { description: "Profile", content: json(profileSchema.nullable()) }, ...common } });
const ensureP = createRoute({ method: "post", path: "/", tags: Pt, summary: "The profile, created from the account's name when missing", responses: { 200: { description: "Profile", content: json(profileSchema) }, ...common } });
const patchP = createRoute({ method: "patch", path: "/", tags: Pt, summary: "Change the display name", request: { body: body(profilePatchSchema) }, responses: { 200: { description: "Saved", content: json(profileSchema) }, ...common, 404: err("No profile") } });

export function createProfileRoutes(s: SettingsService, verify: VerifyAuth) {
  return router(verify)
    .openapi(getP, async (c) => c.json(await s.getProfile(c.get("user").id), 200))
    .openapi(ensureP, async (c) => c.json(await s.ensureProfile(c.get("user")), 200))
    .openapi(patchP, async (c) => c.json(await s.updateProfile(c.get("user").id, c.req.valid("json").displayName), 200));
}
