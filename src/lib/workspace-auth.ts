// Workspace sign-in (SSO): one account for every project, see @pongpakbn/auth.
// Sign-in, registration and password reset live in the Workspace; this app only checks the session it hands back.
// Config comes from env (WDS_AUTH_*). Not set in development = open; not set in production = 503 (fail closed).
import "server-only";

import { cookies } from "next/headers";
import type { ProjectAuthConfig } from "@pongpakbn/auth/config";
import { getSession } from "@pongpakbn/auth/next";
import type { WorkspaceSession } from "@pongpakbn/auth";

export { PROJECT_ID, PUBLIC_PATHS, getAuthConfig } from "./workspace-auth-config";

/** The verified session of the current request (Server Components, route handlers), or null. */
export async function getServerSession(config: ProjectAuthConfig): Promise<WorkspaceSession | null> {
  const jar = await cookies();
  return getSession(new Request(`${config.appUrl}/`, { headers: { cookie: jar.toString() } }), config);
}
