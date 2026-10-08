import type { Metadata } from "next";
import { Anuphan, Inter } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

import { APP_NAME } from "@/lib/navigation";

// Latin text and digits render in Inter; Thai glyphs fall through to Anuphan.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const anuphan = Anuphan({
  variable: "--font-anuphan",
  subsets: ["thai"],
  weight: ["400", "500", "600", "700"],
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
  return (
    <html
      lang="th"
      className={`${inter.variable} ${anuphan.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
