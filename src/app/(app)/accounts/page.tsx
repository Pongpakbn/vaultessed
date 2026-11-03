import type { Metadata } from "next";
import { AccountsContent } from "@/components/accounts/accounts-content";
export const metadata: Metadata = { title: "บัญชีและเงินโอน" };
export default function AccountsPage() { return <AccountsContent />; }
