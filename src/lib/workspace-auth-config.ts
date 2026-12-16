// Workspace sign-in configuration without any Next.js dependency, so the API layer (src/server) can verify sessions
// outside a Next request too (Docker, tests). workspace-auth.ts re-exports these for the pages.
import { defineProjectAuth, readProjectAuthEnv, type ProjectAuthConfig } from "@pongpakbn/auth/config";

export const PROJECT_ID = "vaultessed";

// Reachable without a session: the auth routes, the old sign-in URLs (they redirect to /auth/login) and the API,
// which answers 401 JSON itself instead of redirecting to a sign-in page.
export const PUBLIC_PATHS = ["/auth", "/login", "/register", "/forgot-password", "/reset-password", "/api/v1"] as const;

/** null when WDS_AUTH_* is not set. Throws when it is set but invalid. */
export function getAuthConfig(): ProjectAuthConfig | null {
  const options = readProjectAuthEnv(process.env, PROJECT_ID);
  if (!options) return null;
  return defineProjectAuth({ ...options, publicPaths: PUBLIC_PATHS });
}
