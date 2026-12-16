import { Disclosure } from "@pongpakbn/ui";
import { isStatementRecord } from "@/lib/statement-record";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";

export function StatementOriginDetails({ record }: { record: Expense | Income }) {
  if (!isStatementRecord(record)) return null;
  const origin = record.statementOrigin;
  return <div className="mt-2 whitespace-normal text-xs font-normal"><Disclosure summary="ข้อมูลต้นฉบับจาก SCB Statement">
    <div className="mt-2 space-y-1 break-words text-text-secondary">
      {!origin || origin.legacy ? <p>รายการนำเข้ารุ่นก่อน เก็บข้อมูลต้นฉบับไว้ไม่ครบถ้วน</p> : <>
        <p>{formatDate(origin.date)} · หน้า {origin.page} · {origin.direction === "income" ? "เงินเข้า" : "เงินออก"} {formatCurrency(origin.amount)}</p>
        {origin.balance != null ? <p>ยอดคงเหลือ {formatCurrency(origin.balance)}</p> : null}
        <p>{origin.description}</p>
        <p className="whitespace-pre-wrap">{origin.raw_text}</p>
      </>}
      <p>ข้อมูลจาก Statement แก้ไขไม่ได้</p>
    </div>
  </Disclosure></div>;
}
