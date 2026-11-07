import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { connection } from "next/server";
import "./globals.css";

import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { APP_NAME } from "@/lib/navigation";
import { parseThemePreference, THEME_COOKIE, themeClass } from "@/lib/theme";

// Latin text and digits render in Inter; Thai glyphs use self-hosted Noto.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Self-host the variable Thai font so production builds do not fetch it.
const thai = localFont({
  variable: "--font-thai",
  src: [{ path: "../fonts/noto-sans-thai/NotoSansThai-Variable.ttf", weight: "100 900" }],
  declarations: [{ prop: "unicode-range", value: "U+0E00-0E7F" }],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — จัดการรายรับ รายจ่าย และงบประมาณ`,
    template: `%s — ${APP_NAME}`,
  },
  description:
    "เว็บแอปจัดการการเงินส่วนตัว: รายรับ รายจ่าย บิลประจำ งบประมาณ และภาพรวมในหน้าเดียว",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The proxy's CSP nonce changes per request, so no page may be
  // prerendered: a static page's inline scripts would carry no nonce.
  await connection();
  // Read on the server so the first paint already has the right theme,
  // with no inline script for the CSP to allow.
  const theme = parseThemePreference((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="th"
      className={`${inter.variable} ${thai.variable} ${themeClass(theme)} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider initialPreference={theme}>{children}</ThemeProvider>
        <Toaster />
      </body>
    </html>
  );
}
