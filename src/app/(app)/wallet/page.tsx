import type { Metadata } from "next";
import { Suspense } from "react";
import { WalletContent } from "@/components/wallet/wallet-content";
export const metadata: Metadata = { title: "Accounts & cards" };
// WalletContent reads ?account=, so Next needs a Suspense boundary above it for the static render.
export default function WalletPage() { return <Suspense><WalletContent /></Suspense>; }
