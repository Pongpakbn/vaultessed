// /auth/account — sends the person to their account page in the Workspace (password, display name, avatar).
import { getAuthConfig } from "@/lib/workspace-auth";

export function GET() {
  let config;
  try {
    config = getAuthConfig();
  } catch {
    config = null;
  }
  if (!config) return new Response("Sign-in is not configured", { status: 503 });
  return Response.redirect(`${config.hubUrl}/account`, 302);
}
