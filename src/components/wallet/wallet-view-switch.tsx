"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { SegmentedControl } from "@/components/shared/segmented-control";

export type WalletView = "cards" | "manage";

/** Which half of the "บัญชีและบัตร" page the URL asks for (?view=manage); the cards are the default. */
export function useWalletView(): WalletView {
  return useSearchParams().get("view") === "manage" ? "manage" : "cards";
}

/**
 * Switch between the card gallery and the account/transfer management on the one /wallet page. A query param rather than
 * two routes, so there is a single "บัญชีและบัตร" entry and the old /accounts address can simply redirect here.
 */
export function WalletViewSwitch() {
  const view = useWalletView();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  function change(next: WalletView) {
    const query = new URLSearchParams(params.toString());
    if (next === "manage") query.set("view", "manage"); else query.delete("view");
    router.replace(`${pathname}${query.size ? `?${query}` : ""}`, { scroll: false });
  }
  return <SegmentedControl label="มุมมองบัญชีและบัตร" value={view} onChange={change} options={[["cards", "บัตรของฉัน"], ["manage", "จัดการบัญชีและเงินโอน"]] as const} />;
}
