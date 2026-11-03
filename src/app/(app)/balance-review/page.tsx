import type { Metadata } from "next";
import { BalanceReviewContent } from "@/components/settings/balance-review-content";
export const metadata: Metadata = { title: "ตรวจจุดตัดยอดเงินจริง" };
export default function BalanceReviewPage() { return <BalanceReviewContent />; }
