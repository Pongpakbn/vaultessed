import {
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

type SummaryCard = {
  label: string;
  amount: number;
  icon: LucideIcon;
  iconClass: string;
};

/** Plain white stat card used for the secondary metrics. */
function StatCard({ label, amount, icon: Icon, iconClass }: SummaryCard) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="truncate text-xl font-bold tabular-nums">
            {formatCurrency(amount)}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Overview cards in priority order: balance, safe-to-spend (the product
 * highlight — rendered as a filled hero card), then this month's
 * income and expense.
 */
export function SummaryCards({
  balance,
  monthIncome,
  monthExpense,
  safeToSpend,
}: {
  balance: number;
  monthIncome: number;
  monthExpense: number;
  safeToSpend: number;
}) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1 — ยอดเงินคงเหลือ */}
      <StatCard
        label="ยอดเงินคงเหลือ"
        amount={balance}
        icon={Wallet}
        iconClass="bg-primary-soft text-primary-dark"
      />

      {/* 2 — ใช้ได้อย่างปลอดภัย (Mock): จุดเด่นของระบบ เน้น visual มากที่สุด */}
      <div className="relative overflow-hidden rounded-xl bg-primary p-5 text-primary-foreground shadow-emphasis sm:col-span-2 lg:col-span-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-white/10"
        />
        <div className="relative flex items-center gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <ShieldCheck className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm text-primary-foreground/90">
              ใช้ได้อย่างปลอดภัย (Mock)
            </p>
            <p className="truncate text-2xl font-bold tabular-nums">
              {formatCurrency(safeToSpend)}
            </p>
            <p className="mt-0.5 truncate text-xs text-primary-foreground/75">
              วางแผนใช้จ่ายที่เหลือของเดือนได้สบายใจ
            </p>
          </div>
        </div>
      </div>

      {/* 3 — รายรับเดือนนี้ */}
      <StatCard
        label="รายรับเดือนนี้"
        amount={monthIncome}
        icon={TrendingUp}
        iconClass="bg-success-soft text-success-strong"
      />

      {/* 4 — รายจ่ายเดือนนี้ */}
      <StatCard
        label="รายจ่ายเดือนนี้"
        amount={monthExpense}
        icon={TrendingDown}
        iconClass="bg-danger-soft text-danger"
      />
    </div>
  );
}
