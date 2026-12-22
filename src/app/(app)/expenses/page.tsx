import type { Metadata } from "next";

import { ExpensesContent } from "@/components/expenses/expenses-content";

export const metadata: Metadata = {
  title: "Expenses",
};

// ?add=1 (the mobile quick-add FAB) opens the create form on arrival.
export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string }>;
}) {
  const params = await searchParams;
  return <ExpensesContent initialAddOpen={params.add === "1"} />;
}
