"use client";

import { Label } from "@/components/ui/label";
import { ShuffleIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { useRef, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { EmptyState } from "@/components/shared/empty-state";
import { FieldSelect } from "@/components/shared/field-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionCard } from "@pongpakbn/ui";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { useTransferSuggestions } from "@/hooks/use-transfer-suggestions";
import { accountOptionLabel, sortAccounts } from "@/lib/account-kinds";
import { linkTransferPairs, recordAccountTransfer } from "@/lib/data/transaction-analysis";
import { recordDemoTransferLink } from "@/lib/demo-ledger";
import { formatCurrency, formatDate } from "@/lib/format";
import type { TransferPair, TransferSingle } from "@/lib/transfer-matching";
import type { FinancialAccount } from "@/types/finance";

const HINT_LABEL = { own_transfer: "โอนระหว่างบัญชีตัวเอง", card_payment: "จ่ายบัตรเครดิต", wallet_topup: "เติมเงิน e-wallet", cash_withdrawal: "ถอนเงินสด" } as const;
const text = (row: { statementOrigin?: { description: string } | null; merchantName?: string | null; note: string | null }) => row.statementOrigin?.description || row.merchantName || row.note || "ไม่มีรายละเอียด";

/** Entries that are probably one transfer between the user's own accounts. Nothing is linked until the user confirms. */
export function TransfersReviewContent() {
  const state = useTransferSuggestions();
  const confirmation = useConfirmedAction();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [counterpart, setCounterpart] = useState<Record<string, string>>({});
  const demo = state.status === "ready" && state.demo;
  const accounts = state.status === "ready" ? state.accounts : [];
  const nameOf = (id: string | null | undefined) => accounts.find(a => a.id === id)?.name ?? "บัญชี";

  async function guarded(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); } finally { lock.current = false; setBusy(false); }
  }
  const toInput = (p: TransferPair) => ({ from: p.expense.analysis!.accountId!, to: p.income.analysis!.accountId!, amount: p.expense.amount, date: p.expense.expenseDate, expenseId: p.expense.id, incomeId: p.income.id });
  const demoLink = (pairs: TransferPair[]) => pairs.forEach(p => { const i = toInput(p); recordDemoTransferLink(i.from, i.to, i.amount, i.date, i.expenseId, i.incomeId); });
  const link = (pairs: TransferPair[], message: string) => guarded(async () => {
    if (demo) { demoLink(pairs); setFeedback(`${message} ${pairs.length} รายการ (โหมดตัวอย่าง)`); state.reload(); return; }
    const n = await linkTransferPairs(pairs.map(toInput));
    setFeedback(`${message} ${n} รายการ`); state.reload();
  });
  const dismiss = (expenseId: string | null, incomeId: string | null) => guarded(async () => {
    const problem = await state.dismiss(expenseId, incomeId);
    setFeedback(problem ? "ซ่อนรายการแล้ว แต่ยังจำไม่ได้หลังโหลดใหม่: " + problem : "จำแล้ว จะไม่เสนอรายการนี้อีก");
  });
  const saveSingle = (single: TransferSingle) => guarded(async () => {
    const other = counterpart[single.row.id] ?? single.counterpartId ?? "";
    if (!other) throw new Error("เลือกบัญชีปลายทางหรือต้นทางก่อน");
    const own = single.row.analysis!.accountId!;
    const date = single.direction === "expense" ? single.row.expenseDate : single.row.incomeDate;
    if (demo) {
      if (single.direction === "expense") recordDemoTransferLink(own, other, single.row.amount, date, single.row.id, null);
      else recordDemoTransferLink(other, own, single.row.amount, date, null, single.row.id);
      setFeedback("บันทึกเป็นเงินโอนแล้ว (โหมดตัวอย่าง)"); state.reload(); return;
    }
    if (single.direction === "expense") await recordAccountTransfer(own, other, single.row.amount, date, single.row.id, null);
    else await recordAccountTransfer(other, own, single.row.amount, date, null, single.row.id);
    setFeedback("บันทึกเป็นเงินโอนแล้ว"); state.reload();
  });
  const confirmAll = (pairs: TransferPair[]) => confirmation.request({
    title: `ยืนยันเงินโอน ${pairs.length} คู่?`,
    description: `${pairs.slice(0, 12).map(p => `${formatDate(p.expense.expenseDate)} · ${nameOf(p.expense.analysis?.accountId)} → ${nameOf(p.income.analysis?.accountId)} · ${formatCurrency(p.expense.amount)}`).join("\n")}${pairs.length > 12 ? `\n… และอีก ${pairs.length - 12} คู่` : ""}\nรายการเหล่านี้จะไม่ถูกนับเป็นรายรับและรายจ่าย ยกเลิกการโอนได้ที่หน้าบัญชี`,
    confirmLabel: "ยืนยันทั้งหมด", successMessage: "ยืนยันเงินโอนแล้ว",
    action: async () => {
      if (demo) { demoLink(pairs); setFeedback(`ยืนยันเงินโอน ${pairs.length} รายการแล้ว (โหมดตัวอย่าง)`); state.reload(); return; }
      await linkTransferPairs(pairs.map(toInput)); setFeedback(`ยืนยันเงินโอน ${pairs.length} คู่แล้ว`); state.reload();
    },
  });

  const ready = state.status === "ready" ? state : null;
  const total = ready ? ready.suggestions.confident.length + ready.suggestions.ambiguous.length + ready.suggestions.singles.length : 0;
  const options = (list: FinancialAccount[]) => sortAccounts(list.filter(a => !a.archivedAt)).map(a => ({ value: a.id, label: accountOptionLabel(a) }));
  return <>
    <ActionFeedback message={feedback} />
    <PageHeader back={{ href: "/wallet?view=manage", label: "บัญชีและเงินโอน" }} title="รายการที่น่าจะเป็นเงินโอน" description="เงินที่ย้ายระหว่างบัญชีของคุณไม่ใช่รายรับหรือรายจ่าย ตรวจแล้วยืนยันทีละคู่หรือทั้งกลุ่ม" />
    {state.status === "loading" ? <p role="status">กำลังตรวจรายการ…</p> : null}
    {state.status === "error" ? <div role="alert" className="text-sm text-feedback-danger-foreground">โหลดรายการไม่สำเร็จ <Button variant="outline" size="sm" onClick={state.reload}>ลองอีกครั้ง</Button></div> : null}
    {error ? <p role="alert" className="mb-4 text-sm text-feedback-danger-foreground">{error}</p> : null}
    {ready && accounts.filter(a => !a.archivedAt).length < 2 ? <Card><CardContent><EmptyState icon={<ShuffleIcon className="size-6" aria-hidden="true" />} title="ต้องมีอย่างน้อย 2 บัญชี" description="เพิ่มบัญชีที่หน้าบัญชี แล้วระบุบัญชีให้รายการ ระบบจะหาเงินโอนระหว่างบัญชีให้" action={<Link href="/accounts" className="text-text-link underline">ไปหน้าบัญชี</Link>} /></CardContent></Card> : null}
    {ready && accounts.filter(a => !a.archivedAt).length >= 2 && total === 0 ? <Card><CardContent><EmptyState icon={<ShuffleIcon className="size-6" aria-hidden="true" />} title="ไม่มีรายการที่น่าจะเป็นเงินโอน" description="ระบบดูเฉพาะรายการที่ระบุบัญชีแล้ว ยอดเท่ากัน ต่างบัญชี และห่างกันไม่เกิน 3 วัน ระบุบัญชีให้รายการเพิ่มได้ที่หน้ารายจ่ายและรายรับ" /></CardContent></Card> : null}
    {ready && ready.suggestions.confident.length > 0 ? <SectionCard className="mb-6" title={`ตรงกันชัดเจน (${ready.suggestions.confident.length})`} description="รายจ่ายหนึ่งรายการกับรายรับหนึ่งรายการที่ตรงกันเพียงคู่เดียว" action={<Button disabled={busy || confirmation.busy} onClick={() => confirmAll(ready.suggestions.confident)}>ยืนยันทั้งหมด ({ready.suggestions.confident.length} คู่)</Button>}>
      <ul className="divide-y">{ready.suggestions.confident.map(p => <PairRow key={`${p.expense.id}${p.income.id}`} pair={p} nameOf={nameOf} busy={busy} onConfirm={() => void link([p], "ยืนยันเงินโอน")} onDismiss={() => void dismiss(p.expense.id, p.income.id)} />)}</ul>
    </SectionCard> : null}
    {ready && ready.suggestions.ambiguous.length > 0 ? <SectionCard className="mb-6" title={`ตรงกันหลายทาง (${ready.suggestions.ambiguous.length})`} description="มีรายการอื่นที่ยอดและวันที่ใกล้เคียงกัน เลือกคู่ที่ถูกต้องเอง ยืนยันทั้งหมดในครั้งเดียวไม่ได้">
      <ul className="divide-y">{ready.suggestions.ambiguous.map(p => <PairRow key={`${p.expense.id}${p.income.id}`} pair={p} nameOf={nameOf} busy={busy} onConfirm={() => void link([p], "ยืนยันเงินโอน")} onDismiss={() => void dismiss(p.expense.id, p.income.id)} />)}</ul>
    </SectionCard> : null}
    {ready && ready.suggestions.singles.length > 0 ? <SectionCard className="mb-6" title={`มีฝั่งเดียว (${ready.suggestions.singles.length})`} description="ข้อความในรายการบอกว่าเป็นการย้ายเงินระหว่างบัญชีตัวเอง แต่ยังไม่พบรายการอีกฝั่ง เลือกบัญชีอีกฝั่งแล้วบันทึกเป็นเงินโอน">
      <ul className="divide-y">{ready.suggestions.singles.map(s => {
        const own = s.row.analysis!.accountId!;
        const date = s.direction === "expense" ? s.row.expenseDate : s.row.incomeDate;
        return <li key={s.row.id} className="flex flex-wrap items-end justify-between gap-3 py-4">
          <div className="min-w-0 flex-1"><p className="break-words font-medium">{text(s.row)}</p><p className="text-sm text-text-secondary">{formatDate(date)} · {nameOf(own)} · {s.direction === "expense" ? "เงินออก" : "เงินเข้า"} {formatCurrency(s.row.amount)} · {HINT_LABEL[s.hint]}</p></div>
          <div className="w-56"><Label className="text-xs text-text-secondary" htmlFor={`counterpart-${s.row.id}`}>{s.direction === "expense" ? "ไปบัญชี" : "จากบัญชี"}</Label><FieldSelect id={`counterpart-${s.row.id}`} className="w-full" value={counterpart[s.row.id] ?? s.counterpartId ?? ""} disabled={busy} onValueChange={v => setCounterpart(c => ({ ...c, [s.row.id]: v }))} placeholder="เลือกบัญชี" options={options(accounts).filter(o => o.value !== own)} /></div>
          <div className="flex gap-2"><Button variant="ghost" disabled={busy} onClick={() => void dismiss(s.direction === "expense" ? s.row.id : null, s.direction === "income" ? s.row.id : null)}>ไม่ใช่</Button><Button disabled={busy} onClick={() => void saveSingle(s)}>บันทึกเป็นเงินโอน</Button></div>
        </li>;
      })}</ul>
    </SectionCard> : null}
    {ready ? <p className="text-xs text-text-secondary">เคยกด “ไม่ใช่” แล้วอยากให้เสนออีกครั้ง <Button variant="ghost" size="sm" disabled={busy} onClick={() => void guarded(async () => { await state.clearDismissals(); setFeedback("ล้างรายการที่เคยปฏิเสธแล้ว"); })}>แสดงรายการที่เคยปฏิเสธ</Button>{!ready.dismissalsSaved && !ready.demo ? " · ยังจำการปฏิเสธข้ามการโหลดใหม่ไม่ได้ ต้องติดตั้ง migration 046" : ""}</p> : null}
    {confirmation.confirmation}
  </>;
}

function PairRow({ pair, nameOf, busy, onConfirm, onDismiss }: { pair: TransferPair; nameOf: (id: string | null | undefined) => string; busy: boolean; onConfirm: () => void; onDismiss: () => void }) {
  const { expense, income } = pair;
  return <li className="flex flex-wrap items-center justify-between gap-3 py-4">
    <div className="min-w-0 flex-1">
      <p className="font-medium">{nameOf(expense.analysis?.accountId)} → {nameOf(income.analysis?.accountId)} · <span className="tabular-nums">{formatCurrency(expense.amount)}</span></p>
      <p className="break-words text-sm text-text-secondary">ออก {formatDate(expense.expenseDate)} · {text(expense)}</p>
      <p className="break-words text-sm text-text-secondary">เข้า {formatDate(income.incomeDate)} · {text(income)}</p>
    </div>
    <div className="flex gap-2"><Button variant="ghost" disabled={busy} onClick={onDismiss}>ไม่ใช่</Button><Button disabled={busy} onClick={onConfirm}>ยืนยันเป็นเงินโอน</Button></div>
  </li>;
}
