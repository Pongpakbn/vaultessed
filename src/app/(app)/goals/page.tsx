import type { Metadata } from "next";
import { GoalsContent } from "@/components/goals/goals-content";

export const metadata: Metadata = { title: "Savings goals" };

export default function GoalsPage() {
  return <GoalsContent />;
}
