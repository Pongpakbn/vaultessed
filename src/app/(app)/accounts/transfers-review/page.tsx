import type { Metadata } from "next";
import { TransfersReviewContent } from "@/components/accounts/transfers-review-content";
export const metadata: Metadata = { title: "รายการที่น่าจะเป็นเงินโอน" };
export default function TransfersReviewPage() { return <TransfersReviewContent />; }
