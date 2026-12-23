"use client";

import Link from "next/link";
import { useAuth } from "@/components/providers/auth-provider";
import { SettingsSection } from "@/components/settings/settings-section";

export function AboutSettingsContent() {
  const { user } = useAuth();
  return <>
    <SettingsSection title="Where your data is kept" description={user ? "Entries and settings are stored in Supabase, separately for each user account" : "You are using sample data. Changes are not kept and may reset when you change pages or refresh"}>
      <p className="text-sm text-text-secondary">To import a statement, the PDF is opened in your browser. Only the entries you choose are stored, never the PDF or its password</p>
    </SettingsSection>
    <SettingsSection title="Export data" description="Set the filters you want on the transactions page, then choose Export CSV. Every matching entry is exported, across all pages">
      <div className="flex flex-wrap gap-4 text-sm"><Link href="/expenses" className="inline-flex min-h-11 items-center text-text-brand underline">Export expenses</Link><Link href="/incomes" className="inline-flex min-h-11 items-center text-text-brand underline">Export income</Link></div>
    </SettingsSection>
    <SettingsSection title="When something looks wrong" description="Check the selected month, statement entries, transfers, refunds and possible duplicates before setting a new actual balance">
      <p className="text-sm text-text-secondary">When reporting a problem, include the page, the time and the steps you took. Hide passwords and personal details in any screenshots</p>
      <Link href="/statements" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">Import and check a statement</Link>
    </SettingsSection>
    <SettingsSection title="Version"><p className="text-sm text-text-secondary">vaultessed 0.1.0</p></SettingsSection>
  </>;
}
