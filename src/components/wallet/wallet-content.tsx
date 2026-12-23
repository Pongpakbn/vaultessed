"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { WALLET_TITLE } from "@/lib/navigation";
import { AccountsContent } from "@/components/accounts/accounts-content";
import { useWalletView, WalletViewSwitch } from "@/components/wallet/wallet-view-switch";
import { useDemoMode } from "@/components/layout/demo-mode";
import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { WalletCard } from "@/components/wallet/wallet-card";
import { buttonVariants } from "@/components/ui/button";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { sortAccounts } from "@/lib/account-kinds";
import { toBangkokISODate } from "@/lib/finance-calc";
import { useAuth } from "@/components/providers/auth-provider";
import { walletCardSummary } from "@/lib/wallet";
import { cardDesign, presetDesign, useWalletCardDesigns } from "@/lib/wallet-card-design";
import { cardImage, useWalletCardImages } from "@/lib/wallet-card-images";

const TITLE_PROPS = { title: WALLET_TITLE, tabs: <WalletViewSwitch /> };

/** The list of every card (each opens /wallet/[id]), or, with ?view=manage, adding accounts and recording transfers. */
export function WalletContent() {
  return useWalletView() === "manage" ? <AccountsContent /> : <WalletCards />;
}

function WalletCards() {
  const source = useDashboardSource();
  const { data, mode, status, retryLoad, switchToReal } = source;
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);
  const router = useRouter();
  // The old address of a card, /wallet?account=:id (bookmarks, earlier links), now lives at /wallet/:id.
  const legacyAccountId = useSearchParams().get("account");
  useEffect(() => {
    if (legacyAccountId) router.replace(`/wallet/${encodeURIComponent(legacyAccountId)}`);
  }, [legacyAccountId, router]);
  const today = useMemo(() => toBangkokISODate(new Date()), []);
  const accounts = useMemo(() => sortAccounts((data?.accounts ?? []).filter(a => !a.archivedAt)), [data?.accounts]);
  const [designs] = useWalletCardDesigns();
  const [images] = useWalletCardImages();

  if (legacyAccountId || (status === "loading" && !data)) return <PageSkeleton layout="dashboard" title={WALLET_TITLE} description="All your accounts and cards. Pick one to see it" />;
  if (status === "error") return <><PageHeader {...TITLE_PROPS} /><DashboardLoadError error={source.loadError} onRetry={retryLoad} /></>;
  if (!data) return null;

  const expenses = data.expenses, incomes = data.incomes, transfers = data.transfers ?? [];
  return <>
    <PageHeader {...TITLE_PROPS} description="Pick a card or account to see its balance and details" />
    {!accounts.length ? <Card><CardContent><EmptyState title="No accounts or cards yet" description="Add a bank account, credit card or cash and it will appear here as a card" action={<Link href="/wallet?view=manage&add=1" className={buttonVariants({})}>Add account</Link>} /></CardContent></Card>
      : <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {accounts.map(account => {
          // Keyed on the stored order, not the sorted one, so making a card the default does not repaint it.
          const design = cardDesign(designs, account.id, presetDesign((data.accounts ?? []).findIndex(other => other.id === account.id)));
          return <li key={account.id}>
            <Link href={`/wallet/${encodeURIComponent(account.id)}`} aria-label={`View details of ${account.name}`} className="block rounded-container-md transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <WalletCard account={account} summary={walletCardSummary(account, expenses, incomes, transfers, today)} design={design} image={cardImage(images, account.id)} />
            </Link>
          </li>;
        })}
      </ul>}
  </>;
}
