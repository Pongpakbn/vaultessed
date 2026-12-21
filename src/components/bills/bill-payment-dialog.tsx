"use client";

import { hasAtMostTwoDecimals } from "@/lib/money";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/shared/date-picker";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { getBillPaymentCandidates, recordBillPayment } from "@/lib/data/recurring-bills";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { getDemoLedger, setDemoExpenses } from "@/lib/demo-ledger";
import { withDemoAccount } from "@/lib/demo-accounts";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { findExpenseDuplicates } from "@/lib/data/expense-duplicates";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { AccountSelect } from "@/components/shared/account-select";
import { LockedLink } from "@/components/layout/navigation-lock";
import { useEntryAccounts } from "@/hooks/use-accounts";
import type { Expense, RecurringBill } from "@/types/finance";

/** Connecting a recorded expense never changes its statement-origin data. */
export function BillPaymentDialog({ bill, dueDate, demo, onClose, onSaved }: {
  bill: Pick<RecurringBill, "id" | "name" | "amount"> & { category?: string; accountId?: string | null; cardAccountId?: string | null }; dueDate: string; demo: boolean;
  onClose: () => void; onSaved: () => void;
}) {
  // A card bill is paid by a transfer into the card, never by a new expense.
  const isCardBill = !!bill.cardAccountId;
  const [kind, setKind] = useState<"existing" | "new">("existing");
  const [amount, setAmount] = useState(String(bill.amount));
  const [initialPaidOn] = useState(() => toBangkokISODate(new Date()));
  const [paidOn, setPaidOn] = useState(initialPaidOn);
  const [expenseId, setExpenseId] = useState("");
  const [candidates, setCandidates] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState("");
  const [suggestedId, setSuggestedId] = useState("");
  const confirmation = useConfirmedAction();
  const { accounts, defaultId } = useEntryAccounts();
  const [accountChoice, setAccountChoice] = useState("");
  const accountId = accountChoice === "none" ? "" : accountChoice || (accounts.some(a => a.id === bill.accountId) ? bill.accountId! : defaultId);
  const dirty = kind !== "existing" || amount !== String(bill.amount) || paidOn !== initialPaidOn || expenseId !== suggestedId || search !== "" || accountChoice !== "";
  function requestClose() {
    if (busyRef.current || confirmation.busy) return;
    if (dirty) {
      confirmation.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "ข้อมูลที่กรอกในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: onClose });
    } else onClose();
  }
  useEffect(() => {
    let active = true;
    const load = demo ? Promise.resolve(isCardBill ? [] : getDemoLedger().expenses.filter(e => e.status === "confirmed" && e.analysis?.kind !== "transfer")) : getBillPaymentCandidates(bill.id, dueDate, { accountId: bill.accountId, cardAccountId: bill.cardAccountId });
    load.then(rows => {
      if (!active) return;
      setCandidates(rows); setLoading(false); setError("");
      // An expense with exactly the bill's amount within a week of the due date is almost always this payment: pick it.
      const match = rows.find(row => row.amount === bill.amount && Math.abs(Date.parse(row.expenseDate) - Date.parse(dueDate)) <= 7 * 86_400_000);
      if (match) { setExpenseId(id => id || match.id); setSuggestedId(match.id); }
    }).catch(() => { if (active) { setLoading(false); setError("โหลดรายจ่ายเดิมไม่สำเร็จ กรุณาลองใหม่"); } });
    return () => { active = false; };
  }, [demo, isCardBill, bill.id, bill.amount, bill.accountId, bill.cardAccountId, dueDate, retry]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
    if (kind === "existing" && !expenseId) { setError("กรุณาเลือกรายจ่ายที่บันทึกไว้"); return; }
    const value = Number(amount);
    if (kind === "new" && (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > 10_000_000 || !hasAtMostTwoDecimals(value) || !paidOn || paidOn > toBangkokISODate(new Date()))) { setError("กรุณากรอกยอดจ่ายจริงมากกว่า 0 ไม่เกิน 10,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง และวันที่ไม่เกินวันนี้"); return; }
    busyRef.current = true; setBusy(true); setError("");
    const persist = async () => {
      busyRef.current = true; setBusy(true); setError("");
      try {
        if (!demo) await recordBillPayment(bill.id, dueDate, kind === "existing" ? { kind: "existing", expenseId } : { kind: "new", amount: value, paidOn, accountId: accountId || null });
        else if (kind === "new") {
          setDemoExpenses(prev => [{
            ...withDemoAccount({
              amount: value,
              expenseDate: paidOn,
              category: bill.category ?? "สาธารณูปโภค",
              merchantName: bill.name,
              paymentMethod: null,
              source: "web" as const,
              status: "confirmed" as const,
              note: null,
              accountId: accountId || null,
            }),
            id: `exp-bill-${crypto.randomUUID().slice(0, 8)}`,
            userId: MOCK_USER_ID,
            createdAt: new Date().toISOString(),
          }, ...prev]);
        }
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
  // Expenses from the bill's own account come first; the others stay in the list.
  const fromBillAccount = (e: Expense) => (bill.accountId && e.analysis?.accountId === bill.accountId ? 0 : 1);
  const items = [...candidates].sort((a, b) => fromBillAccount(a) - fromBillAccount(b) || Math.abs(a.amount - bill.amount) - Math.abs(b.amount - bill.amount) || Math.abs(Date.parse(a.expenseDate) - Date.parse(dueDate)) - Math.abs(Date.parse(b.expenseDate) - Date.parse(dueDate)))
    .filter(e => e.id === expenseId || `${e.merchantName ?? ""} ${e.note ?? ""} ${e.amount}`.toLowerCase().includes(search.trim().toLowerCase()))
    .map(e => ({ value: e.id, label: `${formatDate(e.expenseDate)} · ${e.merchantName ?? "ไม่ระบุ"} · ${formatCurrency(e.amount)}` }));
  return <><Dialog open onOpenChange={open => { if (!open) requestClose(); }}><DialogContent className="sm:max-w-lg">
    <DialogHeader><DialogTitle>บันทึกจ่าย {bill.name}</DialogTitle><DialogDescription>งวด {formatDate(dueDate)} · ยอดที่ตั้งไว้ {formatCurrency(bill.amount)}{demo ? " · โหมดตัวอย่าง ไม่บันทึกข้อมูลจริง" : ""}</DialogDescription></DialogHeader>
    <DialogForm onSubmit={submit} disabled={busy} footer={<DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={requestClose}>ยกเลิก</Button><Button type="submit" disabled={busy || (kind === "existing" && (loading || !expenseId))}>{busy ? "กำลังบันทึก…" : "บันทึกว่าจ่ายแล้ว"}</Button></DialogFooter>}>
      {isCardBill ? <p className="text-sm text-text-secondary">บิลนี้คือค่าบัตรเครดิต การจ่ายบัตรเป็นเงินโอนเข้าบัตร ไม่ใช่รายจ่ายใหม่ เลือกรายการโอนเข้าบัตรที่บันทึกไว้แล้ว ถ้ายังไม่มี ให้ <LockedLink className="text-text-brand underline" href="/wallet?view=manage">บันทึกเงินโอนในหน้าบัญชี</LockedLink> หรือนำเข้า Statement แล้วจับคู่เงินโอนก่อน</p>
        : <div className="space-y-2"><p className="text-sm font-medium" aria-hidden="true">วิธีบันทึก</p><SegmentedControl<"existing" | "new"> label="วิธีบันทึก" fullWidth value={kind} onChange={setKind} options={[["existing", "เชื่อมรายจ่ายที่บันทึกแล้ว"], ["new", "สร้างรายจ่ายใหม่"]]} /></div>}
      {kind === "existing" || isCardBill ? <>
        <Field label="ค้นหารายจ่ายเดิม" id="bill-pay-search"><Input value={search} disabled={loading} onChange={event => setSearch(event.target.value)} placeholder="ชื่อร้าน รายละเอียด หรือยอดเงิน" /></Field>
        <Field label="รายจ่ายเดิม" id="bill-pay-expense" hint={<>{expenseId && expenseId === suggestedId ? "เลือกให้แล้ว: ยอดตรงกับบิลและอยู่ใกล้วันครบกำหนด · " : ""}{isCardBill ? "แสดงเฉพาะรายการโอนเข้าบัตรใบนี้" : bill.accountId ? "รายการจากบัญชีของบิลขึ้นก่อน แล้วเรียงยอดที่ใกล้บิล" : "เรียงยอดที่ใกล้บิลก่อน"} · เฉพาะรายการยืนยันแล้วที่ยังไม่เชื่อมบิล ภายใน 31 วันก่อนและหลังวันครบกำหนด</>}>
          <Select value={expenseId || null} disabled={loading || !items.length} items={items} onValueChange={v => setExpenseId(String(v))}><SelectTrigger id="bill-pay-expense" className="w-full"><SelectValue placeholder={loading ? "กำลังโหลด…" : "เลือกรายจ่าย"} /></SelectTrigger><SelectContent>{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent></Select>
        </Field>
        {!loading && !items.length ? <p className="text-sm text-text-secondary">{isCardBill ? "ยังไม่มีรายการโอนเข้าบัตรใบนี้ให้เชื่อม" : "ไม่มีรายจ่ายให้เลือก ถ้ายังไม่ได้บันทึก ให้เลือก “สร้างรายจ่ายใหม่”"}</p> : null}
      </> : <>
        <p className="text-sm text-text-secondary">จะเพิ่มรายจ่ายใหม่ ตรวจก่อนว่ายังไม่ได้บันทึกจากสลิปหรือ Statement</p>
        <Field label="ยอดที่จ่ายจริง" id="bill-pay-amount"><AmountInput value={amount} onValueChange={({ value }) => setAmount(value)} /></Field>
        <Field label="วันที่จ่ายจริง" id="bill-pay-date"><DatePicker id="bill-pay-date" value={paidOn} onChange={setPaidOn} /></Field>
        <AccountSelect id="bill-pay-account" controlClassName="w-full" accounts={accounts} value={accountId} onChange={id => setAccountChoice(id || "none")} />
      </>}
      {error ? <Alert tone="danger" title={error} action={error.startsWith("โหลด") ? <Button type="button" variant="outline" onClick={() => { setLoading(true); setRetry(n => n + 1); }}>ลองโหลดใหม่</Button> : undefined} /> : null}
      {kind === "existing" && !loading && items.length > 0 && !expenseId ? <p className="text-xs text-text-secondary">เลือกรายจ่ายก่อน แล้วปุ่มบันทึกจะกดได้</p> : null}
    </DialogForm>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}
