// Mini PC / Docker entrypoint: the same API without Next.js.   npx tsx src/server/standalone.ts
import { serve } from "@hono/node-server";

import { createApp, defaultDeps } from "./app";

const port = Number(process.env.PORT ?? 4001);
serve({ fetch: createApp(defaultDeps()).fetch, port }, () => console.log(`vaultessed API on http://localhost:${port}/api/v1`));
