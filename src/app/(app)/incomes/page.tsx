import type { Metadata } from "next";

import { IncomesContent } from "@/components/incomes/incomes-content";

export const metadata: Metadata = {
  title: "รายรับ",
};

export default async function IncomesPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const params = await searchParams;
  return <IncomesContent initialAddOpen={params.add === "1"} />;
}
