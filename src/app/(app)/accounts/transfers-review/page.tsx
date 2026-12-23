import type { Metadata } from "next";
import { TransfersReviewContent } from "@/components/accounts/transfers-review-content";
export const metadata: Metadata = { title: "Possible transfers" };
export default function TransfersReviewPage() { return <TransfersReviewContent />; }
