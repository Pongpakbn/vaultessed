/**
 * The request's Cookie header with the values a proxy is about to set merged in.
 *
 * Why: when the access token has expired the proxy renews it, but the new value only travels on the response. The page
 * rendered by that same request still read the expired cookie, decided nobody was signed in, and sent a signed-in person
 * through the whole sign-in redirect again.
 */
export function withRenewedCookies(cookieHeader: string | null, setCookies: readonly string[]): string {
  const jar = new Map<string, string>();
  const put = (pair: string) => {
    const index = pair.indexOf("=");
    if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  };
  (cookieHeader ?? "").split(";").forEach(put);
  // A Set-Cookie line is "name=value; Path=/; ...": only the first part is the cookie itself.
  setCookies.forEach(line => put(line.split(";")[0]));
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}
