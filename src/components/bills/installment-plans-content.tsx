"use client";

import { CalendarClockIcon, PlusIcon } from "@pongpakbn/icons";
import { Checkbox } from "@pongpakbn/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/shared/date-picker";
import { FieldSelect } from "@/components/shared/field-select";
import { plansForAccount } from "@/lib/wallet";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { accountOptionLabel } from "@/lib/account-kinds";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { getInstallments, linkInstallmentPayment, reconcileInstallmentPayment, saveInstallmentPlan, unlinkInstallmentPayment } from "@/lib/data/installments";
import { getExpenses } from "@/lib/data/expenses";
import { calculateInstallments, installmentDates, unpaidInstallments, validateInstallmentTerms, type InstallmentCalculation, type InstallmentPlan, type InstallmentState, type InstallmentTerm } from "@/lib/installments";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import { getDemoLedger } from "@/lib/demo-ledger";
import { notify } from "@/lib/notify";
import type { Expense } from "@/types/finance";

/** `accountId`: only the plans paid with that account (the chosen card); null shows every plan. */
export function InstallmentPlansContent({ demo, accountId = null }: { demo: boolean; accountId?: string | null }) {
  const [state, setState] = useState<InstallmentState | null>(() => demo ? { plans: [], payments: [] } : null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<InstallmentPlan | "new" | null>(null);
  const [paying, setPaying] = useState<{ plan: InstallmentPlan; term: InstallmentTerm } | null>(null);
  const confirmation = useConfirmedAction();
  useEffect(() => {
    if (demo) return;
    let active = true;
    getInstallments().then(next => { if (active) { setState(next); setError(""); } }).catch(error => { if (active) setError(error instanceof Error ? error.message : "โหลดภาระผ่อนไม่สำเร็จ"); });
    return () => { active = false; };
  }, [demo, attempt]);
  async function reload() {
    if (!demo) setState(await getInstallments());
  }
  async function refreshAfterWrite() {
    try { await reload(); }
    catch { setError("บันทึกสำเร็จแล้ว แต่โหลดรายการล่าสุดไม่ได้ กรุณาโหลดใหม่ก่อนแก้ไขต่อ"); setState(null); }
  }
  const shownPlans = state ? (accountId ? plansForAccount(state.plans, accountId) : state.plans) : [];
  const dues = state ? unpaidInstallments({ ...state, plans: shownPlans }) : [];
  const unpaidTotal = dues.reduce((sum, term) => sum + Math.round(term.amount * 100), 0) / 100;
  return <section id="installments" className="mt-8 scroll-mt-20 space-y-4" aria-labelledby="installments-title">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="installments-title" className="text-heading-sm">แผนผ่อน</h2><p className="mt-1 text-sm text-text-secondary">เช่น SPayLater ยอดแต่ละงวดเปลี่ยนได้ มีงวดสุดท้าย และเชื่อมยอดจ่ายจาก Statement ได้</p></div><Button variant="outline" disabled={!state || !!error} onClick={() => setEditing("new")}><PlusIcon className="size-4" aria-hidden="true" />เพิ่มแผนผ่อน</Button></div>
    {error ? <div role="alert" className="space-y-2 text-sm text-feedback-danger-foreground"><p>{error}</p><Button variant="outline" onClick={() => { setError(""); setState(null); setAttempt(value => value + 1); }}>ลองโหลดใหม่</Button></div> : null}
    {!state && !error ? <p role="status" className="text-sm text-text-secondary">กำลังโหลดภาระผ่อน…</p> : null}
    {state ? <>
      {/* Totals and the how-to only once there is a plan; an empty list says it in the empty state instead. */}
      {shownPlans.length > 0 ? <>
        <p className="text-sm">เหลือจ่ายตามแผนที่เปิดติดตาม <span className="font-medium tabular-nums">{formatCurrency(unpaidTotal)}</span> · {dues.length} งวด</p>
        <p className="text-xs text-text-secondary">กรอกยอดเต็มเพื่อช่วยคำนวณงวด หรือใส่ยอดรายเดือนจาก Shopee หลายออเดอร์รวมเป็นแผนเดียวได้ การตั้งแผนยังไม่สร้างรายจ่าย</p>
      </> : <Card><CardContent><EmptyState size="md" icon={<CalendarClockIcon className="size-6" aria-hidden="true" />} title={accountId && state.plans.length ? "ไม่มีแผนผ่อนของบัตรนี้" : "ยังไม่มีแผนผ่อน"} description={accountId && state.plans.length ? "แผนของบัตรอื่นถูกซ่อนไว้ กด “ดูบิลทั้งหมด” ด้านบนเพื่อดู" : "เช่น 800 บาท 2 เดือน แล้ว 500 บาทอีก 2 เดือน จากนั้นจบแผน การตั้งแผนยังไม่สร้างรายจ่าย"} /></CardContent></Card>}
      {shownPlans.map(plan => {
        const payments = new Map(state.payments.filter(payment => payment.planId === plan.id).map(payment => [payment.dueDate, payment]));
        const remaining = plan.terms.filter(term => !payments.has(term.dueDate));
        return <Card key={plan.id}><CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-label-md">{plan.name}</h3><p className="text-xs text-text-secondary">{!plan.isActive ? "พักแผน · ไม่กันเงิน" : remaining.length ? `เหลือ ${remaining.length} จาก ${plan.terms.length} งวด` : "ครบทุกงวดแล้ว"} · งวดสุดท้าย {formatDate(plan.terms.at(-1)!.dueDate)}</p></div><Button variant="outline" disabled={confirmation.busy || !!error} onClick={() => setEditing(plan)}>แก้ยอด/จำนวนงวด</Button></div>
          <ul className="divide-y">{plan.terms.map((term, index) => {
            const payment = payments.get(term.dueDate);
            return <li key={term.dueDate} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm">งวด {index + 1} · {formatDate(term.dueDate)}</p><p className="text-sm font-medium tabular-nums">{formatCurrency(term.amount)} · {payment ? "เชื่อมยอดชำระแล้ว" : term.dueDate < toBangkokISODate(new Date()) ? "ค้างชำระตามแผน" : "ยังไม่เชื่อมยอดชำระ"}</p></div>
              {payment ? <Button variant="ghost" disabled={confirmation.busy || !!error} onClick={() => confirmation.request({ title: "ยกเลิกการเชื่อมยอดชำระ?", description: "รายการ Statement ยังอยู่ครบ งวดนี้จะกลับมาเป็นยังไม่จ่ายและกันเงินอีกครั้ง", confirmLabel: "ยกเลิกการเชื่อม", destructive: true, action: async () => { if (demo) setState(current => current ? { ...current, payments: current.payments.filter(item => item.id !== payment.id) } : current); else { await unlinkInstallmentPayment(payment.id); await refreshAfterWrite(); } } })}>ยกเลิกการเชื่อม</Button> : <Button variant="outline" disabled={!plan.isActive || !!error} onClick={() => setPaying({ plan, term })}>เชื่อมยอดชำระ</Button>}
            </li>;
          })}</ul>
        </CardContent></Card>;
      })}
    </> : null}
    {editing ? <InstallmentPlanForm plan={editing === "new" ? null : editing} payments={state?.payments ?? []} onClose={() => setEditing(null)} onSave={async (name, terms, active, accountId) => {
      const id = editing === "new" ? null : editing.id;
      if (demo) {
        if (state?.plans.some(plan => plan.id !== id && plan.name.trim().toLowerCase() === name.trim().toLowerCase())) throw new Error("มีแผนชื่อนี้แล้ว กรุณาแก้แผนเดิม");
        const plan = { id: id ?? crypto.randomUUID(), name, terms, isActive: active, accountId };
        setState(current => current ? { ...current, plans: id ? current.plans.map(item => item.id === id ? plan : item) : [...current.plans, plan] } : current);
      } else { await saveInstallmentPlan(id, name, terms, active, accountId); await refreshAfterWrite(); }
      notify.success(demo ? "บันทึกแผนแล้ว (ข้อมูลตัวอย่าง)" : "บันทึกแผนผ่อนแล้ว");
    }} /> : null}
    {paying && state ? <InstallmentPaymentDialog plan={paying.plan} term={paying.term} usedIds={state.payments.map(payment => payment.expenseId)} demo={demo} onClose={() => setPaying(null)} onSave={async (expense, adjustAmount) => {
      if (demo) setState(current => current ? { ...current, plans: current.plans.map(plan => plan.id === paying.plan.id && adjustAmount ? { ...plan, terms: plan.terms.map(term => term.dueDate === paying.term.dueDate ? { ...term, amount: expense.amount } : term) } : plan), payments: [...current.payments, { id: crypto.randomUUID(), planId: paying.plan.id, dueDate: paying.term.dueDate, expenseId: expense.id }] } : current);
      else { if (adjustAmount) await reconcileInstallmentPayment(paying.plan.id, paying.term.dueDate, expense.id, paying.term.amount, expense.amount); else await linkInstallmentPayment(paying.plan.id, paying.term.dueDate, expense.id); await refreshAfterWrite(); }
      notify.success("เชื่อมยอดชำระแล้ว · ไม่สร้างรายจ่ายเพิ่ม");
    }} /> : null}
    {confirmation.confirmation}
  </section>;
}

function InstallmentPlanForm({ plan, payments, onClose, onSave }: { plan: InstallmentPlan | null; payments: InstallmentState["payments"]; onClose: () => void; onSave: (name: string, terms: InstallmentTerm[], active: boolean, accountId: string | null) => Promise<void> }) {
  const { accounts } = useEntryAccounts();
  const [accountId, setAccountId] = useState(plan?.accountId ?? "");
  const [name, setName] = useState(plan?.name ?? "SPayLater");
  const [firstDate, setFirstDate] = useState(plan?.terms[0].dueDate ?? toBangkokISODate(new Date()));
  const [count, setCount] = useState(String(plan?.terms.length ?? 4));
  const [amounts, setAmounts] = useState<string[]>(plan?.terms.map(term => String(term.amount)) ?? []);
  const [calculationMode, setCalculationMode] = useState<InstallmentCalculation["mode"]>("principal");
  const [fullAmount, setFullAmount] = useState("");
  const [annualRate, setAnnualRate] = useState("");
  const [regularPayment, setRegularPayment] = useState("");
  const [active, setActive] = useState(plan?.isActive ?? true);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [error, setError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ name, firstDate, count, amounts, active, calculationMode, fullAmount, annualRate, regularPayment, accountId });
  const [initialDraft] = useState(draft);
  function close() { if (lock.current) return; if (draft !== initialDraft) confirmation.request({ title: "ทิ้งแผนที่ยังไม่บันทึก?", description: "ข้อมูลในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: onClose }); else onClose(); }
  let dates: string[] = [];
  try { dates = installmentDates(firstDate, Number(count)); } catch { /* Validation is shown on submit. */ }
  const paidDates = new Set(payments.filter(payment => payment.planId === plan?.id).map(payment => payment.dueDate));
  let calculation: ReturnType<typeof calculateInstallments> | null = null;
  let calculationError = "";
  if (fullAmount.trim()) {
    try { calculation = calculateInstallments({ amount: Number(fullAmount), count: Number(count), mode: calculationMode, annualRate: annualRate.trim() ? Number(annualRate) : undefined, regularPayment: calculationMode === "repaymentTotal" && Number(count) > 1 && regularPayment.trim() ? Number(regularPayment) : undefined }); }
    catch (error) { calculationError = error instanceof Error ? error.message : "คำนวณไม่สำเร็จ"; }
  }
  const totalCents = dates.reduce((sum, _, index) => sum + Math.round(Number(amounts[index] || 0) * 100), 0);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (lock.current) return; setError("");
    try {
      const terms = dates.map((dueDate, index) => ({ dueDate, amount: Number(amounts[index] ?? "") }));
      validateInstallmentTerms(terms);
      if (!name.trim() || name.trim().length > 100) throw new Error("กรุณาระบุชื่อแผนไม่เกิน 100 ตัวอักษร");
      if (plan?.terms.some(term => paidDates.has(term.dueDate) && !terms.some(next => next.dueDate === term.dueDate && next.amount === term.amount))) throw new Error("แก้งวดที่จ่ายแล้วไม่ได้ ให้ยกเลิกการเชื่อมก่อน");
      lock.current = true; setBusy(true);
      await onSave(name.trim(), terms, active, accountId || null); onClose();
    } catch (error) { setError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ"); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="max-h-dialog overflow-y-auto sm:max-w-lg lg:max-w-4xl" showCloseButton={!busy}>
    <DialogHeader><DialogTitle>{plan ? "แก้แผนผ่อน" : "เพิ่มแผนผ่อน"}</DialogTitle><DialogDescription>ใส่ยอดเต็มและจำนวนเดือนเพื่อช่วยกรอกงวด หรือกรอกยอดตามใบแจ้งหนี้ Shopee ได้โดยตรง</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="space-y-4"><fieldset disabled={busy} className="space-y-4">
      <div className="grid gap-6 lg:grid-cols-2">
      <section aria-label="ข้อมูลแผน" className="min-w-0 space-y-4">
      <div className="space-y-1.5"><Label htmlFor="installment-name">ชื่อแผน</Label><Input id="installment-name" value={name} maxLength={100} onChange={event => setName(event.target.value)} required /></div>
      {accounts.length ? <div className="space-y-1.5"><Label htmlFor="installment-account">ผ่อนกับบัญชี/บัตร</Label><FieldSelect id="installment-account" className="w-full" value={accountId} onValueChange={setAccountId} emptyLabel="ไม่ระบุ" options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} /><p className="text-xs text-text-secondary">ไม่บังคับ ใช้เรียงรายการชำระตอนเชื่อมงวดให้รายการของบัญชีนี้ขึ้นก่อน</p></div> : null}
      <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="installment-first-date">วันครบกำหนดงวดแรก</Label><DatePicker id="installment-first-date" value={firstDate} onChange={setFirstDate} /></div><div className="space-y-1.5"><Label htmlFor="installment-count">จำนวนงวดที่ติดตาม</Label><Input id="installment-count" type="number" min="1" max="120" value={count} onChange={event => setCount(event.target.value)} required /></div></div>
      <p className="text-xs text-text-secondary">เริ่มจากงวดที่ต้องติดตาม ไม่ต้องเพิ่มงวดที่ชำระไปก่อนใช้แอป วันครบกำหนดในเดือนสั้นจะปรับเป็นวันสุดท้ายของเดือน</p>
      {dates.length ? <p className="text-sm">สิ้นสุด {formatDate(dates.at(-1)!)} · {dates.length} งวด</p> : null}
      <div className="space-y-3 rounded-container-sm border p-3">
        <h3 className="text-label-md">คำนวณจากยอดเต็ม</h3>
        {paidDates.size ? <p className="text-sm text-text-secondary">แผนนี้มีงวดที่เชื่อมยอดชำระแล้ว จึงปรับยอดเต็มทั้งแผนไม่ได้ แก้ยอดงวดที่ยังไม่จ่ายในตารางงวดได้</p> : <div className="space-y-3">
          <SegmentedControl<"principal" | "repaymentTotal"> label="ยอดเต็มแบบไหน" fullWidth value={calculationMode} onChange={setCalculationMode} options={[["principal", "ยอดซื้อก่อนดอกเบี้ย"], ["repaymentTotal", "ยอดรวมที่ Shopee แจ้ง"]]} />
          <div className="space-y-1.5"><Label htmlFor="installment-full-amount">{calculationMode === "principal" ? "ยอดซื้อก่อนดอกเบี้ย (บาท)" : "ยอดรวมชำระ รวมดอกเบี้ย/ค่าธรรมเนียม (บาท)"}</Label><Input id="installment-full-amount" type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" value={fullAmount} onChange={event => setFullAmount(event.target.value)} /></div>
          {calculationMode === "principal" ? <>
            <div className="space-y-1.5"><Label htmlFor="installment-annual-rate">อัตราดอกเบี้ยต่อปี (%)</Label><Input id="installment-annual-rate" type="number" inputMode="decimal" min="0" max="100" step="any" value={annualRate} placeholder="กรอกตาม Shopee เช่น โปร 0% ให้กรอก 0" onChange={event => setAnnualRate(event.target.value)} /></div>
            <p className="text-xs text-text-secondary">ประมาณแบบลดต้นลดดอก โดยใช้อัตราต่อปี ÷ 12 และรอบเดือนเท่ากัน ยอดจริงอาจต่างตามจำนวนวัน โปรโมชัน ค่าธรรมเนียม และการปัดเศษ กรุณาตรวจกับ Shopee ก่อนบันทึก</p>
            <a href="https://help.shopee.co.th/portal/4/article/104115" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center text-xs text-text-brand underline">ดูวิธีคิดดอกเบี้ยของ SPayLater</a>
          </> : <>
            {Number(count) > 1 ? <div className="space-y-1.5"><Label htmlFor="installment-regular-payment">ยอดงวดปกติจาก Shopee (บาท · ไม่บังคับ)</Label><Input id="installment-regular-payment" type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" value={regularPayment} placeholder="ยอดแต่ละงวดก่อนงวดสุดท้าย" onChange={event => setRegularPayment(event.target.value)} /></div> : null}
            <p className="text-xs text-text-secondary">ใส่ยอดงวดปกติเพื่อใช้กับทุกงวดก่อนงวดสุดท้าย ระบบหักยอดที่เหลือเป็นงวดสุดท้ายโดยคงยอดรวมเดิม หากเว้นว่างจะหารเฉลี่ย ซึ่งอาจไม่ตรงตารางจริงของ Shopee ไม่บวกดอกเบี้ยเพิ่ม</p>
          </>}
          {calculation ? <div role="status" className="space-y-1 text-sm"><p>{calculationMode === "principal" ? "ประมาณการ" : regularPayment.trim() && Number(count) > 1 ? "ตามยอดงวดที่ระบุ" : "หารเฉลี่ย"} {formatCurrency(calculation.amounts[0])} / เดือน · งวดสุดท้าย {formatCurrency(calculation.amounts.at(-1)!)}</p><p>รวม {formatCurrency(calculation.total)}{calculation.interest !== null ? ` · ดอกเบี้ยประมาณ ${formatCurrency(calculation.interest)}` : ""}</p></div> : null}
          {calculationError ? <p className="text-xs text-feedback-danger-foreground">{calculationError}</p> : null}
          <Button type="button" variant="outline" disabled={!calculation || !dates.length} onClick={() => { if (calculation) { setAmounts(calculation.amounts.map(value => value.toFixed(2))); setError(""); } }}>ใส่ยอดคำนวณในทุกงวด</Button>
          <p className="text-xs text-text-secondary">ปุ่มนี้แทนยอดทุกงวดในฟอร์ม ยังไม่บันทึกแผน และแก้แต่ละงวดต่อได้</p>
        </div>}
      </div>
      </section>
      <section aria-labelledby="installment-terms-title" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 id="installment-terms-title" className="text-label-md">ตารางงวด{dates.length ? ` (${dates.length})` : ""}</h3><p className="text-sm tabular-nums">รวม <span className="font-semibold">{formatCurrency(Number.isFinite(totalCents) ? totalCents / 100 : 0)}</span></p></div>
        {/* wds-allow: the terms list scrolls inside the dialog from lg up; half the viewport keeps the summary in view */}
        {dates.length ? <ol className="divide-y rounded-container-sm border lg:max-h-[52svh] lg:overflow-y-auto">{dates.map((date, index) => <li key={index} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3 px-3 py-2"><Label htmlFor={`installment-amount-${index}`} className="min-w-0 text-sm">งวด {index + 1} · {formatDate(date)}{paidDates.has(date) ? <span className="block text-xs text-text-secondary">จ่ายแล้ว</span> : null}</Label><Input id={`installment-amount-${index}`} className="text-right tabular-nums" type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" value={amounts[index] ?? ""} disabled={paidDates.has(date)} onChange={event => setAmounts(current => { const next = [...current]; next[index] = event.target.value; return next; })} required /></li>)}</ol>
          : <p className="rounded-container-sm border p-3 text-sm text-text-secondary">ใส่วันครบกำหนดงวดแรกและจำนวนงวด แล้วตารางงวดจะขึ้นที่นี่</p>}
        <Checkbox label="เปิดติดตามและกันเงินตามงวด" checked={active} onCheckedChange={value => setActive(value === true)} />
      {!active ? <p className="text-sm text-feedback-warning-foreground">พักแผนแล้วจะไม่กันเงินสำหรับงวดที่ยังไม่จ่าย ข้อมูลและประวัติยังอยู่ครบ</p> : null}
      </section>
      </div>
      {error ? <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p> : null}
      <DialogFooter><Button type="button" variant="ghost" onClick={close}>ยกเลิก</Button><Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกแผนผ่อน"}</Button></DialogFooter>
    </fieldset></form>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}

function InstallmentPaymentDialog({ plan, term, usedIds, demo, onClose, onSave }: { plan: InstallmentPlan; term: InstallmentTerm; usedIds: string[]; demo: boolean; onClose: () => void; onSave: (expense: Expense, adjustAmount: boolean) => Promise<void> }) {
  const [rows, setRows] = useState<Expense[]>([]); const [selected, setSelected] = useState("");
  const [search, setSearch] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(true); const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [acceptActual, setAcceptActual] = useState(false);
  useEffect(() => {
    let active = true;
    const load = demo ? Promise.resolve(getDemoLedger().expenses) : getExpenses("all");
    load.then(items => { if (active) { setRows(items); setLoading(false); setError(""); } }).catch(() => { if (active) { setLoading(false); setError("โหลดรายจ่ายไม่สำเร็จ กรุณาลองใหม่"); } });
    return () => { active = false; };
  }, [demo, attempt]);
  const candidates = rows.filter(row => row.status === "confirmed" && !isInternalTransfer(row) && !usedIds.includes(row.id) && row.amount > 0 && row.expenseDate <= toBangkokISODate(new Date()) && Math.abs(Date.parse(row.expenseDate) - Date.parse(term.dueDate)) <= 31 * 86400000)
    .sort((a,b) => Number(b.analysis?.accountId === plan.accountId && !!plan.accountId) - Number(a.analysis?.accountId === plan.accountId && !!plan.accountId) || Number(Math.round(b.amount * 100) === Math.round(term.amount * 100)) - Number(Math.round(a.amount * 100) === Math.round(term.amount * 100)) || Math.abs(Date.parse(a.expenseDate) - Date.parse(term.dueDate)) - Math.abs(Date.parse(b.expenseDate) - Date.parse(term.dueDate)));
  const visible = candidates.filter(row => row.id === selected || `${row.merchantName ?? ""} ${row.note ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selectedExpense = candidates.find(row => row.id === selected);
  const differenceCents = selectedExpense ? Math.round(selectedExpense.amount * 100) - Math.round(term.amount * 100) : 0;
  async function submit(event: FormEvent) {
    event.preventDefault(); if (lock.current || !selectedExpense || (differenceCents !== 0 && !acceptActual)) return;
    lock.current = true; setBusy(true); setError("");
    try { await onSave(selectedExpense, differenceCents !== 0); onClose(); } catch (error) { setError(error instanceof Error ? error.message : "เชื่อมไม่สำเร็จ"); }
    finally { lock.current = false; setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !lock.current) onClose(); }}><DialogContent className="max-h-dialog overflow-y-auto sm:max-w-lg" showCloseButton={!busy}>
    <DialogHeader><DialogTitle>เชื่อมยอดชำระ {plan.name}</DialogTitle><DialogDescription>งวด {formatDate(term.dueDate)} · {formatCurrency(term.amount)} · ใช้รายจ่ายเดิมโดยไม่สร้างรายการใหม่</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="space-y-4"><fieldset disabled={busy || loading} className="space-y-4"><div className="space-y-1.5"><Label htmlFor="installment-payment-search">ค้นหารายการชำระ</Label><Input id="installment-payment-search" value={search} onChange={event => setSearch(event.target.value)} /></div>
      <p className="text-xs text-text-secondary">เลือกรายการชำระเต็มงวดของแผนนี้ แสดงรายจ่ายยืนยันภายใน 31 วันก่อน–หลังงวด ยอดตรงแสดงก่อน ยอดต่างต้องยืนยันใช้ยอดจริง ยังไม่รองรับการทยอยจ่ายหลายรายการต่องวด</p>
      <div className="space-y-2">{visible.map(row => <label key={row.id} className="flex items-start gap-3 rounded-container-sm border p-3 text-sm"><input type="radio" name="installment-payment" value={row.id} checked={selected === row.id} onChange={() => { setSelected(row.id); setAcceptActual(false); setError(""); }} className="mt-1 accent-action-primary-default" /><span>{formatDate(row.expenseDate)} · {row.merchantName || row.category} · {formatCurrency(row.amount)}{row.source === "import_scb" ? " · SCB Statement" : ""}</span></label>)}</div>
      {selectedExpense && differenceCents !== 0 ? <div className="space-y-2 rounded-container-sm border p-3 text-sm"><p>ยอดแผน {formatCurrency(term.amount)} → ยอดจ่ายจริง {formatCurrency(selectedExpense.amount)}</p><p>ต่างกัน {differenceCents > 0 ? "+" : "−"}{formatCurrency(Math.abs(differenceCents) / 100)}</p><label className="flex items-start gap-2"><input type="checkbox" checked={acceptActual} onChange={event => setAcceptActual(event.target.checked)} className="mt-1 accent-action-primary-default" /><span>ยืนยันว่ารายการนี้ชำระเต็มงวด และใช้ยอดจริงแทนยอดแผนของงวดนี้</span></label><p className="text-xs text-text-secondary">ปรับเฉพาะงวดนี้ งวดอื่นคงเดิม รายการต้นฉบับไม่เปลี่ยนและไม่สร้างรายจ่ายเพิ่ม</p></div> : null}
      {!loading && !visible.length ? <EmptyState size="sm" variant="no-results" title="ยังไม่มีรายการชำระในช่วงนี้" description="ลองเปลี่ยนคำค้นหาหรือนำเข้า Statement ที่มียอดชำระก่อน" /> : null}
      <Link href="/statements" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">นำเข้า Statement</Link>
      <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={!selectedExpense || (differenceCents !== 0 && !acceptActual)}>{busy ? "กำลังเชื่อม…" : differenceCents !== 0 ? "ใช้ยอดจริงและเชื่อมงวดนี้" : "เชื่อมยอดชำระ"}</Button></DialogFooter>
    </fieldset>{loading ? <p role="status" className="text-sm">กำลังโหลดรายจ่าย…</p> : null}{error ? <div role="alert" className="space-y-2 text-sm text-feedback-danger-foreground"><p>{error}</p>{!loading ? <Button type="button" variant="outline" disabled={busy} onClick={() => { setLoading(true); setAttempt(value => value + 1); }}>โหลดรายจ่ายใหม่</Button> : null}</div> : null}</form>
  </DialogContent></Dialog>;
}
