import type { Metadata } from "next";

import { BillsContent } from "@/components/bills/bills-content";

export const metadata: Metadata = {
  title: "บิลประจำ",
};

export default function BillsPage() {
  return <BillsContent />;
}
