import { CardsIcon } from "@pongpakbn/icons";

import { BankIcon, CashIcon, WalletIcon } from "@/components/shared/app-icons";
import type { AccountKind } from "@/types/finance";

/**
 * The icon in an account's avatar. It replaces the first letter of the name, which for Thai names is often a leading
 * vowel on its own (a Thai name for cash gave a lone "เ").
 */
export function AccountKindIcon({ kind, className }: { kind: AccountKind | undefined; className?: string }) {
  if (kind === "credit_card") return <CardsIcon className={className} aria-hidden="true" />;
  if (kind === "cash") return <CashIcon className={className} />;
  if (kind === "ewallet") return <WalletIcon className={className} />;
  return <BankIcon className={className} />;
}
