import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the development indicator from covering the mobile Today tab.
  devIndicators: false,
  // next dev prints every Server Function call with its arguments, which
  // would put login and change-password passwords in the terminal.
  logging: { serverFunctions: false },
  // Old addresses. Done here (not as pages that call redirect()) so they cost no render, and query strings such as
  // ?next=/expenses survive: a page-level redirect("/auth/login") threw them away.
  async redirects() {
    const moved = (source: string, destination: string) => ({ source, destination, permanent: false });
    return [
      moved("/login", "/auth/login"),
      moved("/register", "/auth/login"),
      moved("/forgot-password", "/auth/login"),
      moved("/reset-password", "/auth/login"),
      moved("/plans", "/goals"),
      moved("/pending", "/statements"),
      moved("/settings/integrations", "/settings"),
      moved("/settings/notifications", "/settings"),
      // Accounts moved into the wallet page; ?add=1 (the old mobile + button) still opens the add form.
      { source: "/accounts", has: [{ type: "query" as const, key: "add", value: "1" }], destination: "/wallet?view=manage&add=1", permanent: false },
      moved("/accounts", "/wallet?view=manage"),
    ];
  },
  // Baseline security headers for every response.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // HTTPS-only after the first visit. Ignored on plain-http
          // localhost dev; enforced by the browser on the Vercel domain.
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
