// Workspace sign-in (SSO): one account for every project, see @pongpakbn/auth.
// Sign-in, registration and password reset live in the Workspace; this app only checks the session it hands back.
// Config comes from env (WDS_AUTH_*). Not set in development = open; not set in production = 503 (fail closed).
import "server-only";

import { cookies } from "next/headers";
import { defineProjectAuth, readProjectAuthEnv, type ProjectAuthConfig } from "@pongpakbn/auth/config";
import { getSession } from "@pongpakbn/auth/next";
import type { WorkspaceSession } from "@pongpakbn/auth";

export const PROJECT_ID = "vaultessed";

// Reachable without a session: the auth routes and the old sign-in URLs (they redirect to /auth/login).
export const PUBLIC_PATHS = ["/auth", "/login", "/register", "/forgot-password", "/reset-password"] as const;

/** null when WDS_AUTH_* is not set. Throws when it is set but invalid. */
export function getAuthConfig(): ProjectAuthConfig | null {
  const options = readProjectAuthEnv(process.env, PROJECT_ID);
  if (!options) return null;
  return defineProjectAuth({ ...options, publicPaths: PUBLIC_PATHS });
}

/** The verified session of the current request (Server Components, route handlers), or null. */
export async function getServerSession(config: ProjectAuthConfig): Promise<WorkspaceSession | null> {
  const jar = await cookies();
  return getSession(new Request(`${config.appUrl}/`, { headers: { cookie: jar.toString() } }), config);
}
