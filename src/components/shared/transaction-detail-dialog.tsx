"use client";

import { EditIcon, SettingsIcon, TrashIcon } from "@pongpakbn/icons";
import { SignedAmount } from "@pongpakbn/ui";
import { useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { AnalysisBadges } from "@/components/shared/analysis-badges";
import { SourceIcon, SourceTag } from "@/components/shared/source-tag";
import { StatementOriginDetails } from "@/components/shared/statement-origin-details";
import { formatCategory, formatDate, formatSourceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isStatementRecord } from "@/lib/statement-record";
import { expenseCategory, incomeCategory } from "@/lib/transaction-analysis";
import type { Expense, Income } from "@/types/finance";

type Transaction = Expense | Income;

/** No financial writes here: actions use the existing forms and confirmations. */
export function TransactionDetails({ row, onEdit, onAnalyze, onDelete }: {
  row: Transaction;
  onEdit: () => void;
  onAnalyze: () => void;
  onDelete: () => void;
}) {
  const expense = "expenseDate" in row;
  const statement = isStatementRecord(row);
  const occurred = row.occurredAt ?? row.statementOrigin?.occurred_at;
  const time = occurred && Number.isFinite(Date.parse(occurred))
    ? new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(occurred)) + " น."
    : "ไม่ได้ระบุเวลา";
  const category = expense ? expenseCategory(row) : incomeCategory(row);
  const originalCategory = expense ? row.category : row.incomeType;
  const date = formatDate(expense ? row.expenseDate : row.incomeDate);
  const sourceLabel = statement ? "SCB Statement" : formatSourceLabel(row.source);
  const transactionFields = [
    ["วันที่เกิดรายการ", date],
    ["เวลา (ประเทศไทย)", time],
    ["หมวดหมู่สำหรับรายงาน", formatCategory(category)],
    ...(category !== originalCategory ? [["หมวดหมู่เดิม", formatCategory(originalCategory)]] : []),
    ["บัญชี", row.analysis?.accountName || "ยังไม่ได้ระบุบัญชี"],
  ];
  const amountTone = expense ? "text-feedback-danger-foreground" : "text-feedback-success-foreground";
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-container-sm border bg-background-subtle p-4">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2"><span className="text-caption text-text-secondary">{expense ? "เงินออก" : "เงินเข้า"}</span>{expense && <ExpenseStatusBadge status={row.status} />}</div>
        <p className="break-words text-heading-sm font-semibold">{expense ? row.merchantName || row.statementOrigin?.description || "ไม่ระบุผู้รับเงิน" : row.incomeType}</p>
        <AnalysisBadges analysis={row.analysis} />
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className={cn("text-heading-lg font-semibold", amountTone)}><SignedAmount sign={expense ? "-" : "+"} amount={row.amount} /></p>
        <p className="mt-1 text-caption text-text-secondary">{date} · {time}</p>
      </div>
    </div>
    <div className="grid gap-5 sm:grid-cols-2">
      <section aria-labelledby="tx-group-info" className="min-w-0 space-y-3">
        <h3 id="tx-group-info" className="text-label-md text-text-secondary">ข้อมูลรายการ</h3>
        <dl className="space-y-3">{transactionFields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-caption text-text-secondary">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl>
      </section>
      <section aria-labelledby="tx-group-source" className="min-w-0 space-y-3">
        <h3 id="tx-group-source" className="text-label-md text-text-secondary">แหล่งที่มาและการชำระ</h3>
        <dl className="space-y-3">
          <div className="min-w-0"><dt className="text-caption text-text-secondary">แหล่งที่มา</dt><dd className="mt-1"><SourceTag icon={<SourceIcon source={statement ? "import_scb" : row.source} />} label={sourceLabel} /></dd></div>
          {expense && <div className="min-w-0"><dt className="text-caption text-text-secondary">วิธีชำระเงิน</dt><dd className="mt-1 break-words text-sm">{row.paymentMethod ? <SourceTag variant="muted" label={row.paymentMethod} /> : "ไม่ได้ระบุ"}</dd></div>}
          <div className="min-w-0"><dt className="text-caption text-text-secondary">หมายเหตุ</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{row.note || "ไม่มีหมายเหตุ"}</dd></div>
        </dl>
      </section>
    </div>
    {statement && <div className="rounded-container-sm border p-3"><p className="text-sm text-text-secondary">รายการจาก Statement เก็บข้อมูลต้นฉบับไว้ แก้ได้เฉพาะหมวดสำหรับรายงานและการเชื่อมรายการ</p><StatementOriginDetails record={row} /></div>}
    <div className="space-y-3 border-t pt-4">
      <p className="text-caption text-text-secondary">การเปลี่ยนหมวดและการเชื่อมเงินโอนหรือเงินคืนมีผลต่อการคำนวณในรายงาน</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" className="text-feedback-danger-foreground" onClick={onDelete}><TrashIcon className="size-4" aria-hidden="true" />ลบรายการ…</Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={onAnalyze}><SettingsIcon className="size-4" aria-hidden="true" />หมวดหมู่ / เงินโอน / เงินคืน</Button>
          {!statement && <Button onClick={onEdit}><EditIcon className="size-4" aria-hidden="true" />แก้ไขรายการ</Button>}
        </div>
      </div>
    </div>
  </div>;
}

export function TransactionDetailDialog({ row, open, onClose, onEdit, onAnalyze, onDelete }: {
  row: Transaction;
  open: boolean;
  onClose: () => void;
  onEdit: () => void;
  onAnalyze: () => void;
  onDelete: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent className="max-h-dialog overflow-y-auto sm:max-w-2xl" initialFocus={() => {
      if (!opener.current && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
      return heading.current ?? true;
    }} finalFocus={() => open ? opener.current : false}>
      <DialogHeader className="pr-8"><DialogTitle ref={heading} tabIndex={-1}>รายละเอียด{ "expenseDate" in row ? "รายจ่าย" : "รายรับ"}</DialogTitle><DialogDescription>ตรวจข้อมูลเต็มก่อนแก้ไข จัดหมวด หรือลบรายการ</DialogDescription></DialogHeader>
      <TransactionDetails row={row} onEdit={onEdit} onAnalyze={onAnalyze} onDelete={onDelete} />
    </DialogContent>
  </Dialog>;
}
