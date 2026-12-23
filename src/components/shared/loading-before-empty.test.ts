import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CardBillsTab } from "@/components/wallet/wallet-detail-tabs";
import { ListLoadingCard } from "./list-page";

// An empty state is a claim about the user's data, so it may only appear once the data has arrived.
describe("loading before empty", () => {
  it("a list that loads is announced and drawn as skeletons", () => {
    const html = renderToStaticMarkup(createElement(ListLoadingCard, { rows: 2 }));
    expect(html).toContain('role="status"');
    expect(html.match(/data-slot="skeleton"/g)).toHaveLength(2);
  });

  it("the card's bills tab shows skeletons until its installment plans are in", () => {
    const tab = (plans: { plans: []; payments: [] } | null) => renderToStaticMarkup(createElement(CardBillsTab, { accountId: "a", bills: [], plans }));
    expect(tab(null)).toContain('data-slot="skeleton"');
    expect(tab(null)).not.toContain("No bills or installment plans");
    expect(tab({ plans: [], payments: [] })).toContain("No bills or installment plans linked to this card yet");
    expect(tab({ plans: [], payments: [] })).not.toContain('data-slot="skeleton"');
  });
});
