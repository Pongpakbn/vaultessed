import type { Metadata } from "next";
import { WalletContent } from "@/components/wallet/wallet-content";
export const metadata: Metadata = { title: "กระเป๋าบัตร" };
export default function WalletPage() { return <WalletContent />; }
