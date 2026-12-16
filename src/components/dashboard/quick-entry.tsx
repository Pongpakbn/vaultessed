"use client";

import { hasAtMostTwoDecimals } from "@/lib/money";
import { SegmentedControl } from "@/components/shared/segmented-control";

import { PlusIcon } from "@pongpakbn/icons";
import { AmountInput, Disclosure, Field, Spinner } from "@pongpakbn/ui";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldSelect } from "@/components/shared/field-select";
import { Input } from "@/components/ui/input";
import { TimeField } from "@/components/shared/time-field";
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
  const busy = Object.values(drafts).some(value => value.status === "saving");
  const confirmation = useConfirmedAction();
  const displayError = error || draft.error;
  const lock = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Statement import is the main way in; this form is the fallback for cash and anything a statement does not cover,
  // so it is one button that opens a dialog. It also opens when a link such as /#quick-entry (the mobile + button) points at it.
  const [open, setOpenState] = useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    if (!next && window.location.hash === "#quick-entry") window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  };
  useEffect(() => {
    const openFromHash = () => { if (window.location.hash === "#quick-entry") setOpenState(true); };
    // In-app links (Next Link) change the hash without firing hashchange, so also watch clicks on them.
    const openFromLink = (event: MouseEvent) => { if ((event.target as Element | null)?.closest?.("a[href$=\"#quick-entry\"]")) setOpenState(true); };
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
    if (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > MAX_TRANSACTION_AMOUNT || !hasAtMostTwoDecimals(value)) {
      setError("กรอกจำนวนเงินมากกว่า 0 ไม่เกิน 10,000,000 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง"); amountRef.current?.focus(); return;
    }
    if (!date) { setError("กรุณาเลือกวันที่ทำรายการ"); setDetailsOpen(true); requestAnimationFrame(() => document.getElementById("quick-entry-date")?.focus()); return; }
    lock.current = true; setError("");
    try {
      // A date-only entry has no known occurrence time. Reconciliation must
      // not silently assume it happened at the time it was entered.
      const saved = await store.save(kind, async fields => {
        const occurredAt = fields.time ? new Date(`${fields.date}T${fields.time}+07:00`).toISOString() : null;
        if (kind === "expense") await onExpense({ amount: Number(fields.amount), merchantName: fields.description.trim() || null, category: fields.category || "อื่น ๆ", expenseDate: fields.date, status: "confirmed", paymentMethod: fields.payment || null, note: fields.note.trim() || null, source: "web", occurredAt, accountId: accountId || null });
        else await onIncome({ amount: Number(fields.amount), incomeType: fields.category || "อื่น ๆ", incomeDate: fields.date, note: fields.description.trim() || null, occurredAt, accountId: accountId || null });
      }, `บันทึก${kind === "expense" ? "รายจ่าย" : "รายรับ"} ${formatCurrency(value)} แล้ว${demo ? " · ข้อมูลตัวอย่าง" : ""}`);
      // The toast (onSaved) is the confirmation; the dialog closes, and a new entry is one click away.
      if (saved) { onSaved(); setOpen(false); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ ข้อมูลยังอยู่ครบ กรุณาลองใหม่"); }
    finally { lock.current = false; }
  }
  return <>
    {/* Below lg the bottom bar has its own + (it opens this same dialog through #quick-entry), so this one would be a second add button. */}
    <Button type="button" className="max-lg:hidden" onClick={() => setOpen(true)}><PlusIcon className="size-4" aria-hidden="true" />เพิ่มรายการ{hasEntryDraft(draft.fields) ? " (มีฉบับร่าง)" : ""}</Button>
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent id="quick-entry" className="sm:max-w-lg" showCloseButton={!busy}>
        <DialogHeader><DialogTitle>เพิ่มรายการเอง</DialogTitle><DialogDescription>สำหรับเงินสดหรือรายการที่ไม่อยู่ใน Statement</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-3"><SegmentedControl<"expense" | "income"> label="ประเภทรายการ" value={kind} disabled={busy} onChange={type => { store.select(type); setError(""); }} options={[["expense", "รายจ่าย", { icon: <ArrowUpRightIcon className="size-4" aria-hidden="true" /> }], ["income", "รายรับ", { icon: <ArrowDownLeftIcon className="size-4" aria-hidden="true" /> }]]} /></div>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-text-secondary">{busy ? "กำลังบันทึก กรุณารอผล ไม่ต้องกดซ้ำ" : hasEntryDraft(draft.fields) ? "มีฉบับร่าง · เปลี่ยนหน้าแล้วกลับมากรอกต่อได้" : "จำฉบับร่างเมื่อเปลี่ยนหน้า · ล้างเมื่อรีเฟรชหรือปิดเว็บ"}</p>{hasEntryDraft(draft.fields) ? <Button type="button" variant="ghost" size="sm" disabled={busy || confirmation.busy} onClick={() => confirmation.request({ title: "ทิ้งฉบับร่างนี้?", description: `ข้อมูล${kind === "expense" ? "รายจ่าย" : "รายรับ"}ที่กรอกไว้จะถูกล้าง โดยไม่กระทบฉบับร่างอีกประเภท`, confirmLabel: "ทิ้งข้อมูล", destructive: true, action: () => { store.discard(kind); setError(""); } })}>ทิ้งข้อมูล</Button> : null}</div>
        <DialogForm
          onSubmit={save}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>ปิด</Button>
              <Button type="submit" disabled={busy}>{busy ? <><Spinner /> กำลังบันทึก…</> : `บันทึก${kind === "expense" ? "รายจ่าย" : "รายรับ"}`}</Button>
            </DialogFooter>
          }
        >
          <Field label="จำนวนเงิน (บาท)" id="quick-entry-amount" error={displayError || undefined}>
            <AmountInput ref={amountRef} name="amount" placeholder="0.00" value={amount} onValueChange={({ value }) => setAmount(value)} size="lg" />
          </Field>
          <Field label={<>{kind === "expense" ? "จ่ายให้ใคร" : "รับจากใคร / รายละเอียด"} <span className="font-normal text-text-secondary">(ไม่บังคับ)</span></>} id="quick-entry-description">
            <Input value={description} onChange={e => setDescription(e.target.value)} maxLength={kind === "expense" ? MAX_MERCHANT_LENGTH : MAX_NOTE_LENGTH} placeholder={kind === "expense" ? "เช่น กาแฟ ค่าเดินทาง อาหารกลางวัน" : "เช่น เงินเดือน งานพิเศษ"} className="h-12" />
          </Field>
          <Field label="หมวดหมู่" id="quick-entry-category">
            <FieldSelect id="quick-entry-category" className="h-12 w-full" value={category} onValueChange={setCategory} emptyLabel="อื่น ๆ (ยังไม่เลือกหมวด)" options={categories.map(c => ({ value: c, label: c }))} />
          </Field>
          <AccountSelect id="quick-entry-account" accounts={accounts} value={accountId} onChange={chooseAccount} />
          <Disclosure open={detailsOpen} onOpenChange={setDetailsOpen} summary={<>รายละเอียดเพิ่มเติม{date !== toBangkokISODate(new Date()) ? ` · ${formatDate(date)}` : ""}</>}>
            <div className="mt-3 space-y-4">
              <Field label="วันที่ทำรายการ" id="quick-entry-date"><DatePicker id="quick-entry-date" value={date} onChange={setDate} /></Field>
              <Field label="เวลาที่ทำรายการจริง (ไม่บังคับ)" id="quick-entry-time" hint="เว้นว่างหากไม่ทราบ ใช้ตรวจเทียบกับยอดเงินจริงที่คุณอัปเดต"><TimeField id="quick-entry-time" value={time} onChange={setTime} /></Field>
              {kind === "expense" ? <>
                <Field label="วิธีชำระเงิน" id="quick-entry-payment"><FieldSelect id="quick-entry-payment" className="h-12 w-full" value={payment} onValueChange={setPayment} emptyLabel="ยังไม่ระบุ" options={PAYMENT_METHODS.map(method => ({ value: method, label: method }))} /></Field>
                <Field label="หมายเหตุ (ไม่บังคับ)" id="quick-entry-note"><Input value={note} maxLength={MAX_NOTE_LENGTH} onChange={e => setNote(e.target.value)} /></Field>
              </> : null}
            </div>
          </Disclosure>
                  </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
  </>;
}
