"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/shared/date-picker";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { getExpenses } from "@/lib/data/expenses";
import { clearRefundLink, getAccountTransfers, getFinancialAccounts, linkTransferLeg, recordAccountTransfer, recordRefund, removeAccountTransfer, saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { getDemoAccounts, getDemoTransfers } from "@/lib/demo-accounts";
import { clearDemoRefundLink, getDemoLedger, linkDemoTransferLeg, recordDemoRefund, recordDemoTransferLink, removeDemoTransferLink, saveDemoTransactionAnalysis } from "@/lib/demo-ledger";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import { accountOptionLabel, sortAccounts } from "@/lib/account-kinds";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

export function TransactionAnalysisDialog({ row, direction, demo = false, onClose, onSaved, panel = false, onDirtyChange }: { row: Expense | Income; direction: "expense" | "income"; demo?: boolean; onClose: () => void; onSaved: (message: string) => void; /** Draw just the content (no dialog or title), for placing it inside another surface such as a drawer tab. */ panel?: boolean; /** Whether anything was changed or filled in; lets a host ask before discarding it. */ onDirtyChange?: (dirty: boolean) => void }) {
  const [accounts, setAccounts] = useState<FinancialAccount[]>(() => demo ? getDemoAccounts() : []);
  const [transfers, setTransfers] = useState<AccountTransfer[]>(() => demo ? getDemoTransfers() : []);
  const [expenses, setExpenses] = useState<Expense[]>(() => demo && direction === "income" ? getDemoLedger().expenses : []);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const [category, setCategory] = useState(row.analysis?.category ?? "");
  const [account, setAccount] = useState(row.analysis?.accountId ?? "");
  const [treatment, setTreatment] = useState<TransactionAnalysis["balanceTreatment"]>(row.analysis?.balanceTreatment ?? "auto");
  const [touched, setTouched] = useState(false);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [transfer, setTransfer] = useState("");
  const [expense, setExpense] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundDate, setRefundDate] = useState(toBangkokISODate(new Date()));
  const [task, setTask] = useState<"category" | "transfer" | "refund">("category");
  const dirty = category !== (row.analysis?.category ?? "") || account !== (row.analysis?.accountId ?? "") || touched || from !== "" || to !== "" || transfer !== "" || expense !== "" || refundAmount !== "";
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  const date = "expenseDate" in row ? row.expenseDate : row.incomeDate;
  const normal = !row.analysis || row.analysis.kind === "normal";
  useEffect(() => {
    if (demo) return;
    let active = true;
    Promise.all([getFinancialAccounts(), getAccountTransfers(), direction === "income" ? getExpenses("all") : Promise.resolve([])])
      .then(([a, t, e]) => { if (active) { setAccounts(a); setTransfers(t); setExpenses(e); } })
      .catch(() => { if (active) setError("โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและติดตั้ง migration 033"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [demo, direction]);
  function run(label: string, work: () => Promise<unknown>, confirm = true) {
    if (lock.current || loading) return;
    const action = async () => {
      lock.current = true; setBusy(true); setError("");
      try { await work(); onSaved(label + "สำเร็จแล้ว"); onClose(); }
      finally { lock.current = false; setBusy(false); }
    };
    if (confirm) confirmation.request({ title: "ยืนยัน" + label, description: formatDate(date) + " · " + formatCurrency(row.amount) + "\n" + label + "จะอัปเดตการคำนวณในรายงาน", successMessage: label + "สำเร็จแล้ว", action });
    else void action().catch(error => setError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"));
  }
  // Hidden (archived) accounts stay selectable only where this row already uses them.
  const accountOptions = sortAccounts(accounts).filter(a => !a.archivedAt || a.id === row.analysis?.accountId).map(a => ({ value: a.id, label: accountOptionLabel(a) }));
  const content = <>
    {demo && <p className="text-sm text-text-secondary">โหมดตัวอย่าง: เปลี่ยนหมวด ระบุบัญชี และเชื่อมเงินโอน/เงินคืนได้ทันที (บันทึกชั่วคราวในเครื่องและรีเซ็ตเมื่อรีโหลดหน้า)</p>}
    {loading && <p role="status">กำลังโหลดบัญชีและรายการ…</p>}
    {error && <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p>}
    <fieldset disabled={loading || busy} className="space-y-5">
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) ? <SegmentedControl label="เลือกสิ่งที่ต้องการจัดการ" fullWidth value={task} onChange={setTask} options={[["category", "เปลี่ยนหมวด"], ["transfer", "เงินโอน"], ["refund", "เงินคืน"]] as const} /> : null}
      {task === "category" && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("บันทึกหมวดวิเคราะห์", async () => { const t = touched ? treatment : null; if (demo) saveDemoTransactionAnalysis(direction, row.id, category || null, account || null, t); else await saveTransactionAnalysis(direction, row.id, category || null, account || null, t); }, false); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="block"><Label htmlFor="tx-category">หมวดหมู่สำหรับรายงาน</Label><FieldSelect id="tx-category" className="mt-1 w-full" value={category} onValueChange={setCategory} emptyLabel="ใช้หมวดเดิม" options={(direction === "expense" ? CATEGORIES : INCOME_TYPES).map(c => ({ value: c, label: c }))} /></div>
          <div className="block"><Label htmlFor="tx-account">บัญชี</Label><FieldSelect id="tx-account" className="mt-1 w-full" value={account} disabled={row.analysis?.kind === "transfer"} onValueChange={setAccount} emptyLabel="ยังไม่ระบุ" options={accountOptions} />{row.analysis?.kind === "transfer" ? <p className="mt-1 text-xs text-text-secondary">รายการนี้เป็นเงินโอน เปลี่ยนบัญชีได้หลังยกเลิกเงินโอนที่หน้าบัญชี</p> : null}</div>
        </div>
        <details open={row.analysis?.balanceTreatment != null && row.analysis.balanceTreatment !== "auto"} className="space-y-3 rounded-container-sm border p-3"><summary className="summary-full cursor-pointer text-sm font-medium">การเทียบยอดเงินจริง</summary>
        <div className="block"><Label htmlFor="tx-treatment">เทียบกับยอดเงินจริงที่ตั้งล่าสุด</Label><FieldSelect id="tx-treatment" className="mt-1 w-full" value={treatment} onValueChange={value => { setTreatment(value as TransactionAnalysis["balanceTreatment"]); setTouched(true); }} options={[{ value: "auto", label: "ใช้วันและเวลาที่เกิดรายการ" }, { value: "included", label: "รายการนี้รวมอยู่ในยอดที่ตั้งแล้ว" }, { value: "after", label: "รายการนี้เกิดหลังยอดที่ตั้ง" }]} /></div>
        <p className="text-xs text-text-secondary">การระบุจุดตัดใช้เฉพาะรายการวันเดียวกับยอดที่ตั้ง หากตั้งยอดใหม่ต้องตรวจอีกครั้ง</p>
        <Link href="/balance-review" className="block text-sm text-text-brand underline">ดูรายการที่ต้องตรวจเทียบยอดเงินจริง</Link>
        </details>
        <DialogFooter className="border-t pt-3"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกการเปลี่ยนแปลง"}</Button></DialogFooter>
      </form>}
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) && <>
        {task === "transfer" && <section className="border-t pt-4"><h3 className="text-label-md">โอนระหว่างบัญชีของตัวเอง</h3><form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void run("เชื่อมเป็นเงินโอน", async () => {
            const expenseId = direction === "expense" ? row.id : null, incomeId = direction === "income" ? row.id : null;
            if (demo) { if (transfer) linkDemoTransferLeg(transfer, direction, row.id); else recordDemoTransferLink(from, to, row.amount, date, expenseId, incomeId); }
            else if (transfer) await linkTransferLeg(transfer, direction, row.id); else await recordAccountTransfer(from, to, row.amount, date, expenseId, incomeId);
          }); }}>
          <p className="text-xs text-text-secondary">ไม่นับเป็นรายรับ–รายจ่าย และไม่เปลี่ยนเงินรวมทุกบัญชี เชื่อมทั้งขาออกและขาเข้าเข้ารายการโอนเดียวกัน</p>
          <div className="block"><Label htmlFor="tx-transfer">รายการโอน</Label><FieldSelect id="tx-transfer" className="mt-1 w-full" value={transfer} onValueChange={setTransfer} emptyLabel="สร้างรายการโอนจากยอดนี้" options={transfers.filter(t => !(direction === "expense" ? t.expenseId : t.incomeId) && Math.round(t.amount * 100) === Math.round(row.amount * 100) && Math.abs(Date.parse(t.date) - Date.parse(date)) <= 3 * 86400000).map(t => ({ value: t.id, label: `${t.date} · ${accounts.find(a => a.id === t.fromAccountId)?.name} → ${accounts.find(a => a.id === t.toAccountId)?.name} · ${formatCurrency(t.amount)}` }))} /></div>
          {!transfer && <div className="grid gap-3 sm:grid-cols-2"><div className="block"><Label htmlFor="tx-from">จากบัญชี</Label><FieldSelect id="tx-from" required className="mt-1 w-full" value={from} onValueChange={setFrom} placeholder="เลือกต้นทาง" options={accountOptions} /></div><div className="block"><Label htmlFor="tx-to">ไปบัญชี</Label><FieldSelect id="tx-to" required className="mt-1 w-full" value={to} onValueChange={setTo} placeholder="เลือกปลายทาง" options={accountOptions} /></div></div>}
          <DialogFooter className="border-t pt-3"><Link href="/accounts" className="text-xs text-text-brand underline sm:mr-auto">เพิ่มหรือดูบัญชีของฉัน</Link><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit">เชื่อมเป็นเงินโอน</Button></DialogFooter>
        </form></section>}
        {task === "refund" && <section className="border-t pt-4"><h3 className="text-label-md">{direction === "income" ? "เงินรับนี้คือเงินคืนจากรายจ่าย" : "เพิ่มเงินคืนจากรายจ่ายนี้"}</h3><form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void run("เชื่อมเงินคืน", async () => {
            const input = direction === "income" ? { incomeId: row.id } : { amount: Number(refundAmount), date: refundDate };
            const expenseId = direction === "income" ? expense : row.id;
            if (demo) recordDemoRefund(expenseId, input); else await recordRefund(expenseId, input);
          }); }}>
          <p className="text-xs text-text-secondary">เงินคืนลดรายจ่ายสุทธิในเดือนที่ได้รับคืน หากมีเงินรับอยู่แล้ว ให้เปิดจัดหมวดที่รายการรายรับนั้นเพื่อเชื่อมโดยไม่เพิ่มรายการซ้ำ</p>
          {direction === "income" ? <div className="block"><Label htmlFor="tx-expense">รายจ่ายต้นฉบับ</Label><FieldSelect id="tx-expense" required className="mt-1 w-full" value={expense} onValueChange={setExpense} placeholder="เลือกรายจ่าย" options={expenses.filter(e => e.status === "confirmed" && !isInternalTransfer(e) && e.expenseDate <= date && e.amount >= row.amount).map(e => ({ value: e.id, label: `${e.expenseDate} · ${e.merchantName || e.category} · ${formatCurrency(e.amount)}` }))} /></div> : <div className="grid gap-3 sm:grid-cols-2"><div className="block space-y-1.5"><Label htmlFor="tx-refund-amount">ยอดที่ได้รับคืน</Label><Input id="tx-refund-amount" required type="number" inputMode="decimal" min="0.01" max={row.amount} step="0.01" value={refundAmount} onChange={e => setRefundAmount(e.target.value)} /></div><div className="block space-y-1.5"><Label htmlFor="tx-refund-date">วันที่ได้รับคืน</Label><DatePicker id="tx-refund-date" value={refundDate} onChange={setRefundDate} /></div></div>}
          <DialogFooter className="border-t pt-3"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit">{direction === "income" ? "เชื่อมเงินคืน" : "บันทึกเงินคืนที่ได้รับจริง"}</Button></DialogFooter>
        </form></section>}
      </>}
      {!normal && <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); void run("ยกเลิกการเชื่อมรายการ", async () => {
            if (demo) { if (row.analysis?.kind === "refund") clearDemoRefundLink(row.id); else removeDemoTransferLink(row.analysis!.transferId!); }
            else if (row.analysis?.kind === "refund") await clearRefundLink(row.id); else await removeAccountTransfer(row.analysis!.transferId!);
          }); }}><p className="text-sm">{row.analysis?.kind === "transfer" ? "รายการนี้เป็นเงินโอน การยกเลิกจะทำให้ทั้งขาเข้าและขาออกกลับมานับเป็นรายรับ–รายจ่ายตามเดิม" : "รายการนี้เป็นเงินคืน การยกเลิกจะทำให้เงินรับกลับมานับเป็นรายรับตามเดิม"}</p><DialogFooter className="border-t pt-3"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit">ยกเลิกการเชื่อมรายการ</Button></DialogFooter></form>}
    </fieldset>
</>;
  if (panel) return <>{content}{confirmation.confirmation}</>;
  // wds-allow: this dialog leaves more room above and below than the max-h-dialog default
  return <><Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent initialFocus={() => heading.current ?? true} className="max-h-[85dvh] overflow-y-auto sm:max-w-xl" showCloseButton={!busy}>
    <DialogHeader><DialogTitle ref={heading} tabIndex={-1}>จัดการรายการ</DialogTitle><DialogDescription>{formatDate(date)} · {formatCurrency(row.amount)} · เปลี่ยนหมวดหมู่ ระบุเงินโอน หรือเงินคืน</DialogDescription></DialogHeader>
    {content}
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}
