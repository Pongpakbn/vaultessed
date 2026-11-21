import type { Metadata } from "next";
import { BalanceReviewContent } from "@/components/settings/balance-review-content";
export const metadata: Metadata = { title: "ตรวจรายการเทียบยอดเงินจริง" };
export default function BalanceReviewPage() { return <BalanceReviewContent />; }
