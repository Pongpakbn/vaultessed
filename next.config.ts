import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the development indicator from covering the mobile Today tab.
  devIndicators: false,
  // next dev prints every Server Function call with its arguments, which
  // would put login and change-password passwords in the terminal.
  logging: { serverFunctions: false },
  // Baseline security headers for every response. The LINE webhook
  // needs no CORS — LINE's platform is its only caller and it sends
  // no Origin that must be allowed through.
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
