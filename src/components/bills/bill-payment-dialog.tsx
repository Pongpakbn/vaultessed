"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/shared/date-picker";
import { getBillPaymentCandidates, recordBillPayment } from "@/lib/data/recurring-bills";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { mockExpenses } from "@/lib/mock-data";
import { findExpenseDuplicates } from "@/lib/data/expense-duplicates";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import type { Expense, RecurringBill } from "@/types/finance";

/** Connecting a recorded expense never changes its statement-origin data. */
export function BillPaymentDialog({ bill, dueDate, demo, onClose, onSaved }: {
  bill: Pick<RecurringBill, "id" | "name" | "amount">; dueDate: string; demo: boolean;
  onClose: () => void; onSaved: () => void;
}) {
  const [kind, setKind] = useState("existing");
  const [amount, setAmount] = useState(String(bill.amount));
  const [paidOn, setPaidOn] = useState(toBangkokISODate(new Date()));
  const [expenseId, setExpenseId] = useState("");
  const [candidates, setCandidates] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState("");
  const confirmation = useConfirmedAction();
  useEffect(() => {
    let active = true;
    const load = demo ? Promise.resolve(mockExpenses.filter(e => e.status === "confirmed")) : getBillPaymentCandidates(bill.id, dueDate);
    load.then(rows => { if (active) { setCandidates(rows); setLoading(false); setError(""); } }).catch(() => { if (active) { setLoading(false); setError("โหลดรายจ่ายเดิมไม่สำเร็จ กรุณาลองใหม่"); } });
    return () => { active = false; };
  }, [demo, bill.id, dueDate, retry]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
    if (kind === "existing" && !expenseId) { setError("กรุณาเลือกรายจ่ายที่บันทึกไว้"); return; }
    const value = Number(amount);
    if (kind === "new" && (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > 10_000_000 || Math.round(value * 100) / 100 !== value || !paidOn || paidOn > toBangkokISODate(new Date()))) { setError("กรุณากรอกยอดจ่ายจริงมากกว่า 0 ไม่เกิน 10,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง และวันที่ไม่เกินวันนี้"); return; }
    busyRef.current = true; setBusy(true); setError("");
    const persist = async () => {
      busyRef.current = true; setBusy(true); setError("");
      try {
        if (!demo) await recordBillPayment(bill.id, dueDate, kind === "existing" ? { kind: "existing", expenseId } : { kind: "new", amount: value, paidOn });
        onSaved(); onClose();
      } finally { busyRef.current = false; setBusy(false); }
    };
    try {
      const matches = kind === "new" && !demo ? await findExpenseDuplicates({ amount: value, expenseDate: paidOn }) : [];
      if (matches.length) confirmation.request({ title: "พบรายจ่ายที่อาจซ้ำ", description: `${formatCurrency(value)} · ${formatDate(paidOn)} ตรงกับ ${matches.length} รายการ:\n${matches.slice(0, 5).map(row => row.merchantName || row.category).join("\n")}\nกลับไปเชื่อมรายจ่ายเดิม หรือยืนยันสร้างใหม่หากเป็นคนละธุรกรรม`, confirmLabel: "เป็นคนละรายการ สร้างใหม่", action: persist });
      else await persist();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ"); }
    finally { busyRef.current = false; setBusy(false); }
  }
  const items = [...candidates].sort((a, b) => Math.abs(a.amount - bill.amount) - Math.abs(b.amount - bill.amount) || Math.abs(Date.parse(a.expenseDate) - Date.parse(dueDate)) - Math.abs(Date.parse(b.expenseDate) - Date.parse(dueDate)))
    .filter(e => e.id === expenseId || `${e.merchantName ?? ""} ${e.note ?? ""} ${e.amount}`.toLowerCase().includes(search.trim().toLowerCase()))
    .map(e => ({ value: e.id, label: `${formatDate(e.expenseDate)} · ${e.merchantName ?? "ไม่ระบุ"} · ${formatCurrency(e.amount)}` }));
  return <><Dialog open onOpenChange={open => { if (!open && !busyRef.current) onClose(); }}><DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
    <DialogHeader><DialogTitle>บันทึกจ่าย {bill.name}</DialogTitle><DialogDescription>งวด {formatDate(dueDate)} · ยอดที่ตั้งไว้ {formatCurrency(bill.amount)}{demo ? " · โหมดตัวอย่าง ไม่บันทึกข้อมูลจริง" : ""}</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-4">
      {kind === "existing" ? <div className="space-y-2"><Label htmlFor="bill-pay-search">ค้นหารายจ่ายเดิม</Label><Input id="bill-pay-search" value={search} disabled={busy || loading} onChange={event => setSearch(event.target.value)} placeholder="ชื่อร้าน รายละเอียด หรือยอดเงิน" /><p className="text-xs text-text-secondary">เรียงยอดใกล้เคียงบิลก่อน แล้วเทียบวันที่กับงวดที่เลือก</p><Button type="button" variant="outline" disabled={busy} onClick={() => setKind("new")}>ยังไม่มีรายการ สร้างรายจ่ายใหม่</Button></div> : null}
      <div className="space-y-2"><Label htmlFor="bill-pay-kind">วิธีบันทึก</Label><Select value={kind} disabled={busy} items={[{ value: "existing", label: "เชื่อมกับรายจ่ายที่บันทึกแล้ว" }, { value: "new", label: "สร้างรายจ่ายใหม่" }]} onValueChange={v => setKind(String(v))}><SelectTrigger id="bill-pay-kind" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="existing">เชื่อมกับรายจ่ายที่บันทึกแล้ว</SelectItem><SelectItem value="new">สร้างรายจ่ายใหม่</SelectItem></SelectContent></Select></div>
      {kind === "existing" ? <div className="space-y-2"><Label htmlFor="bill-pay-expense">รายจ่ายเดิม</Label><Select value={expenseId || null} disabled={busy || loading || !items.length} items={items} onValueChange={v => setExpenseId(String(v))}><SelectTrigger id="bill-pay-expense" className="w-full"><SelectValue placeholder={loading ? "กำลังโหลด…" : "เลือกรายจ่าย"} /></SelectTrigger><SelectContent>{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent></Select><p className="text-xs text-text-secondary">ใช้ยอดและวันที่จากรายจ่ายเดิม โดยไม่เพิ่มรายจ่ายซ้ำ แสดงรายการยืนยันที่ยังไม่เชื่อมบิล สูงสุด 200 รายการ ภายใน 31 วันก่อน–หลังวันครบกำหนด</p>{!loading && !items.length ? <p className="text-sm text-text-secondary">ไม่มีรายจ่ายให้เลือก หากยังไม่ได้บันทึก ให้เลือกสร้างรายจ่ายใหม่</p> : null}</div> : <>
        <p className="text-sm text-text-secondary">จะเพิ่มรายจ่ายใหม่ ตรวจสอบว่ายังไม่ได้บันทึกผ่านสลิปหรือ Statement</p>
        <div className="space-y-2"><Label htmlFor="bill-pay-amount">ยอดที่จ่ายจริง</Label><Input id="bill-pay-amount" type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} disabled={busy} /></div>
        <div className="space-y-2"><Label htmlFor="bill-pay-date">วันที่จ่ายจริง</Label><DatePicker id="bill-pay-date" value={paidOn} onChange={setPaidOn} /></div>
      </>}
      {error ? <div role="alert" className="space-y-2 text-sm text-feedback-danger-foreground"><p>{error}</p>{error.startsWith("โหลด") ? <Button type="button" variant="outline" onClick={() => { setLoading(true); setRetry(n => n + 1); }}>ลองโหลดใหม่</Button> : null}</div> : null}
      <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={busy || (kind === "existing" && (loading || !expenseId))}>{busy ? "กำลังบันทึก…" : "บันทึกว่าจ่ายแล้ว"}</Button></DialogFooter>
      </fieldset>
    </form>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}
