"use client";

import { SegmentedControl } from "@/components/shared/segmented-control";

import { CheckIcon, ChevronDownIcon, RefreshCwIcon } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { Input } from "@/components/ui/input";
import { TimeField } from "@/components/shared/time-field";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/shared/date-picker";
import { CATEGORIES, INCOME_TYPES, PAYMENT_METHODS, MAX_MERCHANT_LENGTH, MAX_NOTE_LENGTH, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ExpenseInput, IncomeInput } from "@/types/finance";
import { useEntryDrafts } from "@/components/providers/entry-drafts-provider";
import { hasEntryDraft } from "@/lib/entry-drafts";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { useAccounts } from "@/hooks/use-accounts";
import { AccountSelect } from "@/components/shared/account-select";
import { defaultAccount, paymentMethodForKind } from "@/lib/account-kinds";

export function QuickEntry({ demo, preferredAccountId, onExpense, onIncome, onSaved }: { demo: boolean; /** Account chosen on the home page tab; wins over the default account. */ preferredAccountId?: string | null; onExpense: (input: ExpenseInput) => Promise<unknown>; onIncome: (input: IncomeInput) => Promise<unknown>; onSaved: () => void }) {
  const { store, kind, drafts } = useEntryDrafts(demo);
  const draft = drafts[kind];
  const { amount, description, category, date, time, payment, note, account } = draft.fields;
  const { accounts } = useAccounts(demo);
  const preferred = accounts.find(a => a.id === preferredAccountId) ?? defaultAccount(accounts);
  const accountId = account === "none" ? "" : account || preferred?.id || "";
  const setAmount = (value: string) => store.update(kind, { amount: value });
  const setDescription = (value: string) => store.update(kind, { description: value });
  const setCategory = (value: string) => store.update(kind, { category: value });
  const setDate = (value: string) => store.update(kind, { date: value });
  const setTime = (value: string) => store.update(kind, { time: value });
  const setPayment = (value: string) => store.update(kind, { payment: value });
  const setNote = (value: string) => store.update(kind, { note: value });
  const chooseAccount = (id: string) => {
    const implied = kind === "expense" ? paymentMethodForKind(accounts.find(a => a.id === id)?.kind) : null;
    store.update(kind, { account: id || "none", ...(implied && !payment ? { payment: implied } : {}) });
  };
  const [error, setError] = useState("");
  const success = error ? "" : draft.success;
  const busy = Object.values(drafts).some(value => value.status === "saving");
  const confirmation = useConfirmedAction();
  const displayError = error || draft.error;
  const lock = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  // Statement import is the main way in; this form is the fallback for cash and
  // anything a statement does not cover, so it starts collapsed. It opens when a
  // draft is waiting, or when a link such as /#quick-entry points at it.
  const [open, setOpen] = useState(() => hasEntryDraft(draft.fields));
  useEffect(() => {
    const openFromHash = () => { if (window.location.hash === "#quick-entry") setOpen(true); };
    // In-app links (Next Link) change the hash without firing hashchange, so also watch clicks on them.
    const openFromLink = (event: MouseEvent) => { if ((event.target as Element | null)?.closest?.("a[href$=\"#quick-entry\"]")) setOpen(true); };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    document.addEventListener("click", openFromLink);
    return () => { window.removeEventListener("hashchange", openFromHash); document.removeEventListener("click", openFromLink); };
  }, []);
  const categories = kind === "expense" ? CATEGORIES : INCOME_TYPES;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || busy) return;
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > MAX_TRANSACTION_AMOUNT || Math.round(value * 100) / 100 !== value) {
      setError("กรอกจำนวนเงินมากกว่า 0 ไม่เกิน 10,000,000 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง"); amountRef.current?.focus(); return;
    }
    if (!date) { setError("กรุณาเลือกวันที่ทำรายการ"); if (detailsRef.current) detailsRef.current.open = true; requestAnimationFrame(() => document.getElementById("quick-entry-date")?.focus()); return; }
    lock.current = true; setError("");
    try {
      // A date-only entry has no known occurrence time. Reconciliation must
      // not silently assume it happened at the time it was entered.
      const saved = await store.save(kind, async fields => {
        const occurredAt = fields.time ? new Date(`${fields.date}T${fields.time}+07:00`).toISOString() : null;
        if (kind === "expense") await onExpense({ amount: Number(fields.amount), merchantName: fields.description.trim() || null, category: fields.category || "อื่น ๆ", expenseDate: fields.date, status: "confirmed", paymentMethod: fields.payment || null, note: fields.note.trim() || null, source: "web", occurredAt, accountId: accountId || null });
        else await onIncome({ amount: Number(fields.amount), incomeType: fields.category || "อื่น ๆ", incomeDate: fields.date, note: fields.description.trim() || null, occurredAt, accountId: accountId || null });
      }, `บันทึก${kind === "expense" ? "รายจ่าย" : "รายรับ"} ${formatCurrency(value)} แล้ว${demo ? " · ข้อมูลตัวอย่าง" : ""}`);
      if (saved) { onSaved(); requestAnimationFrame(() => amountRef.current?.focus()); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ ข้อมูลยังอยู่ครบ กรุณาลองใหม่"); }
    finally { lock.current = false; }
  }
  return <section id="quick-entry" aria-labelledby="quick-entry-title" className="scroll-mt-20 rounded-container-md border bg-surface-card p-5 text-text-primary">
    <details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden"><span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1"><h2 id="quick-entry-title" className="text-heading-sm">เพิ่มรายการเอง</h2><span className="text-xs text-text-secondary">สำหรับเงินสดหรือรายการที่ไม่อยู่ใน Statement</span></span><ChevronDownIcon className={`size-4 shrink-0 text-text-secondary transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" /></summary>
    <div className="mt-4 mb-4 flex flex-wrap items-center justify-between gap-3"><SegmentedControl<"expense" | "income"> label="ประเภทรายการ" value={kind} disabled={busy} onChange={type => { store.select(type); setError(""); }} options={[["expense", "รายจ่าย", { icon: <ArrowUpRightIcon className="size-4" aria-hidden="true" /> }], ["income", "รายรับ", { icon: <ArrowDownLeftIcon className="size-4" aria-hidden="true" /> }]]} /></div>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-text-secondary">{busy ? "กำลังบันทึก กรุณารอผล ไม่ต้องกดซ้ำ" : hasEntryDraft(draft.fields) ? "มีฉบับร่าง · เปลี่ยนหน้าแล้วกลับมากรอกต่อได้" : "จำฉบับร่างเมื่อเปลี่ยนหน้า · ล้างเมื่อรีเฟรชหรือปิดเว็บ"}</p>{hasEntryDraft(draft.fields) ? <Button type="button" variant="ghost" size="sm" disabled={busy || confirmation.busy} onClick={() => confirmation.request({ title: "ทิ้งฉบับร่างนี้?", description: `ข้อมูล${kind === "expense" ? "รายจ่าย" : "รายรับ"}ที่กรอกไว้จะถูกล้าง โดยไม่กระทบฉบับร่างอีกประเภท`, confirmLabel: "ทิ้งข้อมูล", destructive: true, action: () => { store.discard(kind); setError(""); } })}>ทิ้งข้อมูล</Button> : null}</div>
    <form onSubmit={save} noValidate className="space-y-4 2xl:max-w-4xl"><fieldset disabled={busy} className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="space-y-2 xl:col-span-2"><Label htmlFor="quick-entry-amount">จำนวนเงิน (บาท)</Label><Input ref={amountRef} id="quick-entry-amount" name="amount" type="number" min="0.01" max={MAX_TRANSACTION_AMOUNT} step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={!!error} aria-describedby={displayError ? "quick-entry-error" : undefined} className="h-16 px-4 sm:h-20 text-heading-xl md:text-heading-xl" /></div>
      <div className="space-y-2"><Label htmlFor="quick-entry-description">{kind === "expense" ? "จ่ายให้ใคร" : "รับจากใคร / รายละเอียด"} <span className="font-normal text-text-secondary">(ไม่บังคับ)</span></Label><Input id="quick-entry-description" value={description} onChange={e => setDescription(e.target.value)} maxLength={kind === "expense" ? MAX_MERCHANT_LENGTH : MAX_NOTE_LENGTH} placeholder={kind === "expense" ? "เช่น กาแฟ ค่าเดินทาง อาหารกลางวัน" : "เช่น เงินเดือน งานพิเศษ"} className="h-12" /></div>
      <div className="space-y-2"><Label htmlFor="quick-entry-category">หมวดหมู่</Label><FieldSelect id="quick-entry-category" className="h-12 w-full" value={category} onValueChange={setCategory} emptyLabel="อื่น ๆ (ยังไม่เลือกหมวด)" options={categories.map(c => ({ value: c, label: c }))} /></div>
      <AccountSelect id="quick-entry-account" accounts={accounts} value={accountId} onChange={chooseAccount} />
      <details ref={detailsRef} className="border-t pt-3 xl:col-span-2"><summary className="min-h-11 cursor-pointer py-2 text-sm text-text-secondary">รายละเอียดเพิ่มเติม{date !== toBangkokISODate(new Date()) ? ` · ${formatDate(date)}` : ""}</summary><div className="mt-3 space-y-4"><div className="space-y-2"><Label htmlFor="quick-entry-date">วันที่ทำรายการ</Label><DatePicker id="quick-entry-date" value={date} onChange={setDate} /></div><div className="space-y-2"><Label htmlFor="quick-entry-time">เวลาที่ทำรายการจริง (ไม่บังคับ)</Label><TimeField id="quick-entry-time" value={time} onChange={setTime} /><p className="text-xs text-text-secondary">เว้นว่างหากไม่ทราบ ใช้ตรวจเทียบกับยอดเงินจริงที่คุณอัปเดต</p></div>{kind === "expense" ? <><div className="block space-y-2 text-sm"><label htmlFor="quick-entry-payment">วิธีชำระเงิน</label><FieldSelect id="quick-entry-payment" className="h-12 w-full" value={payment} onValueChange={setPayment} emptyLabel="ยังไม่ระบุ" options={PAYMENT_METHODS.map(method => ({ value: method, label: method }))} /></div><div className="space-y-2"><Label htmlFor="quick-entry-note">หมายเหตุ (ไม่บังคับ)</Label><Input id="quick-entry-note" value={note} maxLength={MAX_NOTE_LENGTH} onChange={e => setNote(e.target.value)} /></div></> : null}</div></details>
    </fieldset>{displayError ? <p id="quick-entry-error" role="alert" className="text-sm text-feedback-danger-foreground">{displayError}</p> : null}
    <Button type="submit" disabled={busy} className="h-12 w-full">{busy ? <><RefreshCwIcon className="size-4 animate-spin" aria-hidden="true" /> กำลังบันทึก…</> : `บันทึก${kind === "expense" ? "รายจ่าย" : "รายรับ"}`}</Button>
    <p role="status" aria-live="polite" className="flex min-h-5 items-start gap-2 text-xs text-feedback-success-foreground">{success ? <><CheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{success}</> : null}</p></form>
    </details>
    {confirmation.confirmation}
  </section>;
}
