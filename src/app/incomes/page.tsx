import type { Metadata } from "next";

import { IncomesContent } from "@/components/incomes/incomes-content";

export const metadata: Metadata = {
  title: "รายรับ",
};

export default function IncomesPage() {
  return <IncomesContent />;
}
