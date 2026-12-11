"use client";

import { CardsIcon, CheckIcon, ChevronDownIcon } from "@pongpakbn/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, useSidebarFrame } from "@pongpakbn/ui";
import { useRouter } from "next/navigation";

import { useEntryAccounts } from "@/hooks/use-accounts";
import { sortAccounts } from "@/lib/account-kinds";
import { ALL_ACCOUNTS } from "@/lib/home-account-view";
import { useSelectedAccount } from "@/lib/selected-account";
import { CARD_TYPE_LABEL, cardAccentSlot, cardVariant, type CardAccentSlot } from "@/lib/wallet";
import { cn } from "@/lib/utils";

const SLOT_CLASS: Record<CardAccentSlot, string> = {
  1: "wallet-card-slot-1 wallet-accent-dot",
  2: "wallet-card-slot-2 wallet-accent-dot",
  3: "wallet-card-slot-3 wallet-accent-dot",
  4: "wallet-card-slot-4 wallet-accent-dot",
  5: "wallet-card-slot-5 wallet-accent-dot",
  6: "wallet-card-slot-6 wallet-accent-dot",
};

function Dot({ slot, className }: { slot: CardAccentSlot; className?: string }) {
  return <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", SLOT_CLASS[slot], className)} />;
}

/**
 * The app-wide account switcher: the same chosen card as the wallet page and every list, changeable from any page.
 * In the sidebar (default) it is a full-width trigger under the brand; `compact` is the pill in the phone header.
 * Hidden with fewer than two visible accounts.
 */
export function SidebarAccountSwitcher({ compact = false }: { compact?: boolean }) {
  const { accounts } = useEntryAccounts();
  const visible = sortAccounts(accounts.filter(a => !a.archivedAt));
  const { selected, account, select } = useSelectedAccount(visible);
  const router = useRouter();
  // The phone header is rendered inside SidebarFrame too, so the hook is safe there; compact ignores it.
  const { collapsed: frameCollapsed } = useSidebarFrame();
  const collapsed = !compact && frameCollapsed;
  if (visible.length < 2) return null;

  const activeIndex = account ? visible.findIndex(a => a.id === account.id) : -1;
  const activeSlot = account ? cardAccentSlot(account.id, activeIndex) : null;
  const name = account ? account.name : "ทุกบัญชี";
  const lead = activeSlot ? <Dot slot={activeSlot} /> : <CardsIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />;

  const trigger = compact ? (
    <button type="button" aria-label={`บัญชีที่แสดง: ${name}`} className="flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-2.5 py-1.5 transition-colors hover:bg-interactive-hover wds-focus-ring">
      {lead}
      <span className="max-w-32 truncate whitespace-nowrap text-xs font-medium text-text-primary">{name}</span>
      <ChevronDownIcon className="size-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
    </button>
  ) : (
    <button
      type="button"
      aria-label={collapsed ? `บัญชีที่แสดง: ${name}` : undefined}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-control-md border border-border-subtle bg-surface-card px-2.5 py-2 text-left text-sm transition-colors hover:bg-interactive-hover wds-focus-ring",
        collapsed && "size-10 justify-center px-0"
      )}
    >
      {lead}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate whitespace-nowrap font-medium text-text-primary">{name}</span>
            <span className="block truncate whitespace-nowrap text-caption text-text-secondary">{account ? CARD_TYPE_LABEL[cardVariant(account.kind)] : `รวม ${visible.length} บัญชี`}</span>
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
        </>
      )}
    </button>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-56" align={compact ? "end" : "start"}>
        <DropdownMenuLabel>เลือกบัญชี / บัตร</DropdownMenuLabel>
        <DropdownMenuItem icon={<CardsIcon size="sm" />} onSelect={() => select(ALL_ACCOUNTS)}>
          <span className="flex w-full items-center justify-between gap-3 whitespace-nowrap">
            ทุกบัญชี
            {selected === ALL_ACCOUNTS ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {visible.map((a, i) => (
          <DropdownMenuItem key={a.id} icon={<Dot slot={cardAccentSlot(a.id, i)} />} onSelect={() => select(a.id)}>
            <span className="flex w-full items-center justify-between gap-3">
              <span className="truncate whitespace-nowrap">{a.name}</span>
              {selected === a.id ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<CardsIcon size="sm" />} onSelect={() => router.push("/wallet")}>
          <span className="whitespace-nowrap">เปิดกระเป๋าบัตร</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
