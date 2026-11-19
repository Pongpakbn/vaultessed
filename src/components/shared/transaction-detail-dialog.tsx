"use client";

import { EditIcon, SettingsIcon, TrashIcon } from "@pongpakbn/icons";
import { useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { AnalysisBadges } from "@/components/shared/analysis-badges";
import { SignedAmount } from "@/components/shared/signed-amount";
import { StatementOriginDetails } from "@/components/shared/statement-origin-details";
import { formatCategory, formatDate, formatSourceLabel } from "@/lib/format";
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
  const fields = [
    ["วันที่เกิดรายการ", formatDate(expense ? row.expenseDate : row.incomeDate)],
    ["เวลา (ประเทศไทย)", time],
    ["หมวดหมู่สำหรับรายงาน", formatCategory(category)],
    ...(category !== originalCategory ? [["หมวดหมู่เดิม", formatCategory(originalCategory)]] : []),
    ...(expense ? [["วิธีชำระเงิน", row.paymentMethod || "ไม่ได้ระบุ"]] : []),
    ["แหล่งที่มา", statement ? "SCB Statement" : formatSourceLabel(row.source)],
    ["บัญชี", row.analysis?.accountName || "ยังไม่ได้ระบุบัญชี"],
  ];
  return <div className="space-y-5">
    <div className="rounded-container-sm border bg-background-subtle/30 p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2"><span className="text-xs text-text-secondary">{expense ? "เงินออก" : "เงินเข้า"}</span>{expense && <ExpenseStatusBadge status={row.status} />}</div>
      <p className={`text-heading-lg tabular-nums ${expense ? "text-feedback-danger-foreground" : "text-feedback-success-foreground"}`}><SignedAmount sign={expense ? "−" : "+"} amount={row.amount} /></p>
      <p className="mt-2 break-words font-medium">{expense ? row.merchantName || row.statementOrigin?.description || "ไม่ระบุผู้รับเงิน" : row.incomeType}</p>
      <AnalysisBadges analysis={row.analysis} />
    </div>
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-text-secondary">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}<div className="sm:col-span-2"><dt className="text-xs text-text-secondary">หมายเหตุ</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{row.note || "ไม่มีหมายเหตุ"}</dd></div></dl>
    {statement && <div className="rounded-container-sm border p-3"><p className="text-sm text-text-secondary">รายการจาก Statement เก็บข้อมูลต้นฉบับไว้ แก้ได้เฉพาะหมวดสำหรับรายงานและการเชื่อมรายการ</p><StatementOriginDetails record={row} /></div>}
    <div className="space-y-3 border-t pt-4"><p className="text-sm font-medium">จัดการรายการนี้</p><div className="flex flex-wrap gap-2">{!statement && <Button onClick={onEdit}><EditIcon aria-hidden="true" />แก้ไขรายการ</Button>}<Button variant="outline" onClick={onAnalyze}><SettingsIcon aria-hidden="true" />หมวดหมู่ / เงินโอน / เงินคืน</Button></div><p className="text-xs text-text-secondary">การเปลี่ยนหมวดและการเชื่อมเงินโอนหรือเงินคืนมีผลต่อการคำนวณในรายงาน</p></div>
    <div className="flex justify-end border-t pt-3"><Button variant="ghost" className="text-feedback-danger-foreground" onClick={onDelete}><TrashIcon aria-hidden="true" />ลบรายการ…</Button></div>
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
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" initialFocus={() => {
      if (!opener.current && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
      return heading.current ?? true;
    }} finalFocus={() => open ? opener.current : false}>
      <DialogHeader className="pr-8"><DialogTitle ref={heading} tabIndex={-1}>รายละเอียด{ "expenseDate" in row ? "รายจ่าย" : "รายรับ"}</DialogTitle><DialogDescription>ตรวจข้อมูลเต็มก่อนแก้ไข จัดหมวด หรือลบรายการ</DialogDescription></DialogHeader>
      <TransactionDetails row={row} onEdit={onEdit} onAnalyze={onAnalyze} onDelete={onDelete} />
    </DialogContent>
  </Dialog>;
}
