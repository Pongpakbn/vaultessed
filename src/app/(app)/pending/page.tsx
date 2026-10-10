import type { Metadata } from "next";

import { PendingReviewContent } from "@/components/pending/pending-review-content";

export const metadata: Metadata = {
  title: "รอตรวจสอบ",
};

export default function PendingPage() {
  return <PendingReviewContent />;
}
