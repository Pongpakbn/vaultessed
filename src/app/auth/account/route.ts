// /auth/account — sends the person to their account page in the Workspace (password, display name, avatar).
import { getAuthConfig } from "@/lib/workspace-auth";

export function GET(request: Request) {
  let config;
  try {
    config = getAuthConfig();
  } catch {
    config = null;
  }
  if (!config) return Response.redirect(new URL("/auth/error?reason=unconfigured", request.url), 303);
  return Response.redirect(`${config.hubUrl}/account`, 302);
}
