// Content-Security-Policy for every page the proxy serves.
//
// Scripts are nonce-locked ('strict-dynamic' lets Next's own chunks
// load the rest), so an injected <script> or inline handler never runs.
// Styles allow 'unsafe-inline': recharts and base-ui write style=""
// attributes, which a nonce cannot cover, and a nonce in style-src
// would switch 'unsafe-inline' off.

/** Fresh per request; Next reads it back out of the CSP header. */
export function createNonce(): string {
  return btoa(crypto.randomUUID());
}

const WORKSPACE_ORIGIN = "https://wds-workspace.vercel.app";

export function buildCsp({
  nonce,
  supabaseUrl,
  isDev,
}: {
  nonce: string;
  supabaseUrl: string | null;
  isDev: boolean;
}): string {
  const supabase = supabaseUrl ? new URL(supabaseUrl) : null;
  // The Workspace is always allowed: changing the profile picture posts the project token there (POST /api/profile/).
  const connect = ` ${WORKSPACE_ORIGIN}${supabase ? ` ${supabase.origin} wss://${supabase.host}` : ""}`;
  const directives = [
    "default-src 'self'",
    // React dev tooling rebuilds server error stacks with eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // PDF.js decrypts/parses locally in a same-origin module worker.
    "worker-src 'self'",
    `connect-src 'self'${connect}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join("; ");
}
