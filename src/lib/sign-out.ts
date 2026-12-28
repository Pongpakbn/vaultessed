// Sign out of this app, then hand the person to their Workspace account page to sign out everywhere else.
//
// The package's own logout asks Supabase to end every session with this app's access token, and Supabase answers
// 403 to an OAuth client's token. Only the Workspace can do that, so this app just drops its own cookies.
import { clearCookie, cookieNames, isSameOrigin } from "@pongpakbn/auth/core";
import type { ProjectAuthConfig } from "@pongpakbn/auth/config";

export function signOutOfThisApp(request: Request, config: ProjectAuthConfig): Response {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!isSameOrigin(request.url, request.headers.get("origin"), config.appUrl)) return new Response("Forbidden", { status: 403 });

  const secure = new URL(config.appUrl).protocol === "https:";
  const names = cookieNames(secure);
  const response = Response.json({ next: `${config.hubUrl}/account` }, { headers: { "Cache-Control": "no-store" } });
  for (const name of [names.access, names.refresh, names.transaction]) {
    response.headers.append("Set-Cookie", clearCookie(name, { secure, sameSite: "Lax" }));
  }
  return response;
}
