import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { connection } from "next/server";
import "./globals.css";

import { APP_NAME } from "@/lib/navigation";

// Latin text and digits render in Inter; Thai glyphs fall through to DB Heavent.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// unicode-range keeps DB Heavent to the Thai block so digits and Latin stay in
// Inter. The face runs small, so size-adjust brings it level with Inter.
// 600 resolves to the Bold file (no SemiBold in the family).
const dbHeavent = localFont({
  variable: "--font-db-heavent",
  src: [
    { path: "../fonts/db-heavent/DBHeavent-Regular.ttf", weight: "400" },
    { path: "../fonts/db-heavent/DBHeavent-Medium.ttf", weight: "500" },
    { path: "../fonts/db-heavent/DBHeavent-Bold.ttf", weight: "700" },
  ],
  declarations: [
    { prop: "unicode-range", value: "U+0E00-0E7F" },
    { prop: "size-adjust", value: "115%" },
  ],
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
      className={`${inter.variable} ${dbHeavent.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
