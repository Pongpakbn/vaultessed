"use client";

import Link from "next/link";
import { CardsIcon } from "@pongpakbn/icons";

import { Button } from "@/components/ui/button";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { accountOptionLabel } from "@/lib/account-kinds";
import { useSelectedAccount } from "@/lib/selected-account";

/**
 * Shown on every page that follows the chosen card, only while a card is chosen:
 * says whose data is on screen and how to change it, so a forgotten choice never looks like missing data.
 */
export function SelectedAccountBar({ note }: { note?: string }) {
  const { accounts } = useEntryAccounts();
  const { account, select } = useSelectedAccount(accounts);
  if (!account) return null;
  return <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-container-sm border bg-background-subtle px-3 py-2 text-sm">
    <CardsIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
    <span className="min-w-0 flex-1">กำลังดู <span className="font-medium">{accountOptionLabel(account)}</span>{note ? <span className="text-text-secondary"> · {note}</span> : null}</span>
    <Link href="/wallet" className="text-text-brand underline">เปลี่ยนบัตร</Link>
    <Button variant="ghost" size="sm" onClick={() => select("all")}>ดูทุกบัญชี</Button>
  </div>;
}
