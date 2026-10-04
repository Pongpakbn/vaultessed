import {
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";

/** Tiny tag marking a number computed from demo (mock) data. */
function MockTag() {
  return (
    <span className="ml-1.5 rounded bg-warning/15 px-1.5 py-0.5 align-middle text-[10px] font-medium text-warning-strong">
      ตัวอย่าง
    </span>
  );
}

type SummaryCard = {
  label: string;
  amount: number;
  icon: LucideIcon;
  iconClass: string;
  /** True when the number comes from the demo dataset. */
  mock?: boolean;
  /** True while the real value is still being fetched. */
  loading?: boolean;
};

/** Plain white stat card used for the secondary metrics. */
function StatCard({
  label,
  amount,
  icon: Icon,
  iconClass,
  mock,
  loading,
}: SummaryCard) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">
            {label}
            {mock && !loading ? <MockTag /> : null}
          </p>
          {loading ? (
            <Skeleton className="mt-1.5 h-6 w-28" />
          ) : (
            <p className="truncate text-xl font-bold tabular-nums">
              {formatCurrency(amount)}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Month overview: this month's income and expense (confirmed only),
 * plus the hero card "คงเหลือจากรายการที่บันทึก" = รายรับ − รายจ่าย
 * ของเดือนที่เลือก. This is deliberately NOT labelled as a real bank
 * balance — the full safe-to-spend system is a future round.
 */
export function SummaryCards({
  monthIncome,
  monthExpense,
  monthBalance,
  incomeMock = false,
  incomeLoading = false,
  expenseMock = false,
  expenseLoading = false,
  balanceMock = false,
  balanceLoading = false,
}: {
  monthIncome: number;
  monthExpense: number;
  monthBalance: number;
  incomeMock?: boolean;
  incomeLoading?: boolean;
  expenseMock?: boolean;
  expenseLoading?: boolean;
  balanceMock?: boolean;
  balanceLoading?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {/* 1 — คงเหลือจากรายการที่บันทึก (สูตรเบื้องต้น) — the hero
          comes FIRST: it is the number the user came for. */}
      <div className="relative overflow-hidden rounded-xl bg-primary p-5 text-primary-foreground shadow-emphasis">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-white/10"
        />
        <div className="relative flex items-center gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <Wallet className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm text-primary-foreground/90">
              คงเหลือจากรายการที่บันทึก
              {balanceMock && !balanceLoading ? (
                <span className="ml-1.5 rounded bg-white/15 px-1.5 py-0.5 align-middle text-[10px] font-medium text-primary-foreground/90">
                  ตัวอย่าง
                </span>
              ) : null}
            </p>
            {balanceLoading ? (
              <Skeleton className="mt-1.5 h-7 w-32" />
            ) : (
              <p
                className={`truncate text-2xl font-bold tabular-nums ${monthBalance < 0 ? "text-primary-foreground" : ""}`}
              >
                {formatCurrency(monthBalance)}
              </p>
            )}
            <p className="mt-0.5 text-xs text-primary-foreground/75">
              รายรับ − รายจ่ายของเดือนที่เลือก · ไม่ใช่ยอดเงินในบัญชีจริง
            </p>
          </div>
        </div>
      </div>

      {/* 2 — รายรับเดือนนี้ */}
      <StatCard
        label="รายรับเดือนนี้"
        amount={monthIncome}
        icon={TrendingUp}
        iconClass="bg-success-soft text-success-strong"
        mock={incomeMock}
        loading={incomeLoading}
      />

      {/* 3 — รายจ่ายเดือนนี้ (confirmed เท่านั้น) */}
      <StatCard
        label="รายจ่ายเดือนนี้"
        amount={monthExpense}
        icon={TrendingDown}
        iconClass="bg-danger-soft text-danger"
        mock={expenseMock}
        loading={expenseLoading}
      />
    </div>
  );
}
