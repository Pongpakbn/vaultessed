// On Web (Vercel): the Hono API served by a Next.js catch-all route handler. Next hands over a standard Request, so no
// adapter is needed. For Docker on a Mini PC the same app runs from src/server/standalone.ts.
import { createApp, defaultDeps } from "@/server/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const app = createApp(defaultDeps());
const handler = (request: Request) => app.fetch(request);

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE, handler as OPTIONS };
