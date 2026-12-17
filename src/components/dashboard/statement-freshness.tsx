import { Alert } from "@pongpakbn/ui";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { isStatementStale, statementAgeDays } from "@/lib/statement-freshness";

/**
 * Says which day the bank figures are read up to. Bank balances come from statements only, so this is the age of
 * "เงินที่ใช้ได้". A gentle nudge to import again appears once it is more than a week old.
 */
export function StatementFreshness({ statementDate, today }: { statementDate: string | null; today: string }) {
  if (!statementDate) {
    return <p className="text-sm text-text-secondary">ยังไม่มีข้อมูลธนาคารจาก Statement <Link href="/statements" className="text-text-link underline">นำเข้า Statement</Link></p>;
  }
  const label = `ข้อมูลธนาคารล่าสุดถึงวันที่ ${formatDate(statementDate)} (จาก Statement)`;
  if (!isStatementStale(statementDate, today)) return <p className="text-sm text-text-secondary">{label}</p>;
  return (
    <Alert
      tone="warning"
      title={`${label} · ผ่านมา ${statementAgeDays(statementDate, today)} วัน`}
      action={<Link href="/statements" className={buttonVariants({ variant: "outline", size: "sm" })}>อัปเดต Statement</Link>}
    />
  );
}
