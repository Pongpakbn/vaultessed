import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";

export type AmountSign = "+" | "-" | "none" | "auto";

const SIGN_TEXT = { "+": { symbol: "+", spoken: "plus " }, "-": { symbol: "−", spoken: "minus " }, none: { symbol: "", spoken: "" } };

/**
 * A baht amount with its direction: "−฿120.00" on screen, "minus 120.00 Thai baht" to a screen reader (readers skip "−฿").
 * The design system's SignedAmount writes "THB 120.00" in English and has no option for the ฿ sign the rest of the app uses.
 */
export function SignedAmount({ amount, sign = "auto", colored = false }: { amount: number; sign?: AmountSign; colored?: boolean }) {
  const money = formatCurrency(Math.abs(amount));
  const isZero = money === formatCurrency(0);
  const direction = isZero ? "none" : sign !== "auto" ? sign : amount < 0 ? "-" : "none";
  const { symbol, spoken } = SIGN_TEXT[direction];
  return (
    <span className={cn("tabular-nums", colored && direction === "+" && "text-feedback-success-foreground", colored && direction === "-" && "text-feedback-danger-foreground")}>
      <span aria-hidden="true">{symbol}{money}</span>
      <span className="sr-only">{spoken}{money.replace("฿", "")} Thai baht</span>
    </span>
  );
}
