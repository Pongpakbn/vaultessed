/**
 * Asks /auth/token who is signed in here; it renews the session cookies on the way when the access token has expired.
 * The route takes only a GET with this header: a POST gets 405, and a request without the header gets 403.
 */
export function askTokenRoute(fetchImpl: typeof fetch): Promise<Response> {
  return fetchImpl("/auth/token", { headers: { "x-wds-auth": "1" }, credentials: "same-origin", cache: "no-store" });
}

/**
 * True only when the token route itself says nobody is signed in here (401) or this account lost access (403).
 *
 * Why: the token cache answers null for every failure, so on its own a network drop or an identity-provider outage looks
 * the same as a sign-out, and leaving the page then throws away whatever is half-typed in a form.
 */
export async function sessionEnded(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await askTokenRoute(fetchImpl);
    return response.status === 401 || response.status === 403;
  } catch {
    return false; // offline: nobody answered, so nothing is known
  }
}
