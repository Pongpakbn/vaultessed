import type { Metadata } from "next";

import { BudgetsContent } from "@/components/budgets/budgets-content";

export const metadata: Metadata = {
  title: "งบประมาณ",
};

export default function BudgetsPage() {
  return <BudgetsContent />;
}
