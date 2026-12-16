import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const healthRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["system"],
  summary: "Liveness check",
  responses: {
    200: {
      description: "The API is up",
      content: { "application/json": { schema: z.object({ status: z.literal("ok"), time: z.string() }) } },
    },
  },
});

export const healthRoutes = new OpenAPIHono().openapi(healthRoute, (c) => c.json({ status: "ok" as const, time: new Date().toISOString() }, 200));
