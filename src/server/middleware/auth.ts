import type { MiddlewareHandler } from "hono";
import { getSession } from "@pongpakbn/auth/next";
import type { AuthUser } from "@pongpakbn/auth";

import { AppError } from "../../domain/errors";
import { getLocalDevToken, isLocalDevAuth } from "../../lib/local-dev-auth";
import { getAuthConfig } from "../../lib/workspace-auth-config";

/** Resolves the signed-in user from request headers, or throws an AppError (401 / 503). Framework-agnostic. */
export type VerifyAuth = (headers: Headers) => Promise<AuthUser>;

/** Verifies the Workspace session cookie (same session the pages use). Production never runs unauthenticated. */
export const verifyAuth: VerifyAuth = async (headers) => {
  if (isLocalDevAuth()) return (await getLocalDevToken()).user; // local testing switch, never in production
  let config;
  try {
    config = getAuthConfig();
  } catch {
    throw AppError.unavailable("The sign-in service is not set up correctly"); // set but invalid: never fall back to open
  }
  if (!config) {
    if (process.env.NODE_ENV === "production") throw AppError.unavailable("The sign-in service is not set up yet");
    throw AppError.unauthorized(); // development without WDS_AUTH_*: the pages run on sample data, the API needs a user
  }
  const request = new Request(`${config.appUrl}/`, { headers: { cookie: headers.get("cookie") ?? "" } });
  const session = await getSession(request, config);
  if (!session) throw AppError.unauthorized();
  return session.user;
};

export type AuthEnv = { Variables: { user: AuthUser } };

/** Thin Hono wrapper: puts the verified user on the context. */
export const requireAuth = (verify: VerifyAuth): MiddlewareHandler<AuthEnv> => async (c, next) => {
  c.set("user", await verify(c.req.raw.headers));
  await next();
};
