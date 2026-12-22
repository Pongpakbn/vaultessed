import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { WdsProvider } from "@pongpakbn/ui";
import "./globals.css";

import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { APP_NAME } from "@/lib/navigation";
import { parseThemePreference, resolveTheme, SYSTEM_THEME_SCRIPT, THEME_COOKIE } from "@/lib/theme";

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — Track income, expenses and budgets`,
    template: `%s — ${APP_NAME}`,
  },
  description:
    "A personal finance web app: income, expenses, recurring bills, budgets and an overview in one place",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The proxy's CSP nonce changes per request, so no page may be
  // prerendered: a static page's inline scripts would carry no nonce.
  await connection();
  // Read on the server so the first paint already has the right theme.
  const theme = parseThemePreference((await cookies()).get(THEME_COOKIE)?.value);
  // The proxy puts the nonce in the request's CSP header; the one inline
  // script below (system theme, before first paint) needs it to run.
  const csp = (await headers()).get("content-security-policy") ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  return (
    <html
      lang="en"
      data-brand="default"
      data-control-border="soft"
      data-theme={resolveTheme(theme, false)}
      suppressHydrationWarning
      className="h-full antialiased font-sans"
    >
      <head>
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <WdsProvider lang="en" currency="THB">
          <ThemeProvider initialPreference={theme}>{children}</ThemeProvider>
          <Toaster />
        </WdsProvider>
      </body>
    </html>
  );
}
