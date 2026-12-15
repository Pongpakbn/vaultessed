import type { Metadata } from "next";
import { Suspense } from "react";
import { WalletDetailContent } from "@/components/wallet/wallet-detail-content";

export const metadata: Metadata = { title: "รายละเอียดบัตร" };

// Next 16: params is a Promise.
export default async function WalletDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // WalletDetailContent reads ?tab=, so Next needs a Suspense boundary above it.
  return <Suspense><WalletDetailContent accountId={id} /></Suspense>;
}
