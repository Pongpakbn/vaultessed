import type { Metadata } from "next";
import { AccountsContent } from "@/components/accounts/accounts-content";
export const metadata: Metadata = { title: "บัญชีและบัตร" };
export default function AccountsPage() { return <AccountsContent />; }
