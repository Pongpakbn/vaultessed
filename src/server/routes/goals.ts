import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { errorSchema, uuidParamSchema } from "../../domain/schemas/common";
import { goalInputSchema, goalMoneySchema, goalPatchSchema, goalSchema } from "../../domain/schemas/goals";
import { requireAuth, type AuthEnv, type VerifyAuth } from "../middleware/auth";
import { validationHook } from "../middleware/error-handler";
import type { GoalsService } from "../services/goals.service";

const tags = ["goals"];
const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const errors = {
  400: { description: "Invalid input", content: json(errorSchema) },
  401: { description: "Not signed in", content: json(errorSchema) },
} as const;

const list = createRoute({ method: "get", path: "/", tags, summary: "List savings goals", responses: { 200: { description: "Goals, oldest first", content: json(z.array(goalSchema)) }, 401: errors[401], 503: { description: "Migration 037 missing or database unavailable", content: json(errorSchema) } } });
const create = createRoute({ method: "post", path: "/", tags, summary: "Create a savings goal", request: { body: { required: true, content: json(goalInputSchema) } }, responses: { 201: { description: "Created", content: json(goalSchema) }, ...errors, 409: { description: "Name already used", content: json(errorSchema) } } });
const update = createRoute({ method: "patch", path: "/{id}", tags, summary: "Update a savings goal (also archives or reopens it)", request: { params: uuidParamSchema, body: { required: true, content: json(goalPatchSchema) } }, responses: { 200: { description: "Updated", content: json(goalSchema) }, ...errors, 404: { description: "Not found", content: json(errorSchema) }, 409: { description: "Name already used, or the saved amount is no longer the expected one", content: json(errorSchema) } } });
const moveMoney = createRoute({ method: "post", path: "/{id}/money", tags, summary: "Add money to a savings goal, or take it out with a negative amount", request: { params: uuidParamSchema, body: { required: true, content: json(goalMoneySchema) } }, responses: { 200: { description: "The goal with its new saved amount", content: json(goalSchema) }, ...errors, 404: { description: "Not found", content: json(errorSchema) }, 409: { description: "The saved amount would go below 0 or over the ceiling", content: json(errorSchema) } } });
const remove = createRoute({ method: "delete", path: "/{id}", tags, summary: "Delete a savings goal", request: { params: uuidParamSchema }, responses: { 204: { description: "Deleted" }, ...errors, 404: { description: "Not found", content: json(errorSchema) } } });

/** Thin router: validated input in, service call, JSON out. No SQL, no business rules. */
export function createGoalsRoutes(service: GoalsService, verify: VerifyAuth) {
  const router = new OpenAPIHono<AuthEnv>({ defaultHook: validationHook });
  router.use("*", requireAuth(verify));
  return router
    .openapi(list, async (c) => c.json(await service.list(c.get("user").id), 200))
    .openapi(create, async (c) => c.json(await service.create(c.get("user").id, c.req.valid("json")), 201))
    .openapi(update, async (c) => c.json(await service.update(c.get("user").id, c.req.valid("param").id, c.req.valid("json")), 200))
    .openapi(moveMoney, async (c) => c.json(await service.moveMoney(c.get("user").id, c.req.valid("param").id, c.req.valid("json").amount), 200))
    .openapi(remove, async (c) => { await service.remove(c.get("user").id, c.req.valid("param").id); return c.body(null, 204); });
}
