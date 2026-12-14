import type { Metadata } from "next";
import { WalletContent } from "@/components/wallet/wallet-content";
export const metadata: Metadata = { title: "บัญชีและบัตร" };
export default function WalletPage() { return <WalletContent />; }
