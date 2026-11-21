import { redirect } from "next/navigation";

// The Plans page repeated the bills, installments and budget pages. Its one summary of its own (what is
// due in the next 14 days, overdue items, budgets at risk) now lives on the home page, so old links land there.
export default function PlansPage() {
  redirect("/");
}
