import type { Metadata } from "next";
import { StatementImport } from "@/components/statements/statement-import";

export const metadata: Metadata = { title: "Import statement" };
export default function StatementsPage() { return <StatementImport />; }
