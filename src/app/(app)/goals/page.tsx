import type { Metadata } from "next";
import { GoalsContent } from "@/components/goals/goals-content";

export const metadata: Metadata = { title: "เป้าหมายออม" };

export default function GoalsPage() {
  return <GoalsContent />;
}
