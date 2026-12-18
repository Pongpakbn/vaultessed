/**
 * The sign-in link can reach /auth/callback twice (a second tab, a prefetch, a reload of the returned page). The first
 * request signs the person in and clears the one-time login cookie, so the second one fails with "link already used"
 * even though the session is fine. When that happens to someone who already holds a session cookie, send them home
 * instead of showing the error. "/" is behind the proxy, so a stale cookie just goes on to the login page.
 */
const SESSION_COOKIE = /(?:^|;\s*)(?:__Host-)?wds-(?:at|rt)=/;

export const hasSessionCookie = (cookieHeader: string | null): boolean => !!cookieHeader && SESSION_COOKIE.test(cookieHeader);

export const isSessionError = (response: Response): boolean =>
  response.status >= 300 && response.status < 400 && /\/auth\/error\?reason=session$/.test(response.headers.get("location") ?? "");

export function forgiveReusedCallback(request: Request, response: Response): Response {
  if (isSessionError(response) && hasSessionCookie(request.headers.get("cookie"))) {
    return Response.redirect(new URL("/", request.url), 303);
  }
  return response;
}
