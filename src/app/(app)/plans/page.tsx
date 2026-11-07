import type { Metadata } from "next";
import { PlansContent } from "@/components/plans/plans-content";
export const metadata: Metadata = { title: "แผนการเงิน" };
export default function PlansPage() { return <PlansContent />; }
