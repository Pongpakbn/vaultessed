"use client";

import { DatabaseIcon, LockIcon } from "@pongpakbn/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { SectionCard } from "@pongpakbn/ui";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { loadFinanceSnapshot, type FinanceSnapshot } from "@/lib/data/dashboard-core";
import { saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { toBangkokISODate } from "@/lib/finance-calc";
import { isInternalTransfer, relationToBalance } from "@/lib/transaction-analysis";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";

export function BalanceReviewContent() {
  const [feedback, setFeedback] = useState("");
  const [lastReview, setLastReview] = useState<{ direction: "expense" | "income"; row: Expense | Income; anchor: string } | null>(null);
  const { ready, user } = useAuth(); const [snapshot, setSnapshot] = useState<FinanceSnapshot | null>(null);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const load = useCallback(async () => { const client = getSupabaseBrowserClient(); if (!client) throw new Error("กรุณาเชื่อมต่อฐานข้อมูลก่อน"); const now = new Date(); const next = await loadFinanceSnapshot(client, null, toBangkokISODate(now).slice(0, 7) + "-01", now); setSnapshot(next); return next; }, []);
  // Synchronize the signed-in account with an asynchronous database read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready && user) void load().catch(() => setError("โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและ migration 033")); }, [ready, user, load]);
  async function review(direction: "expense" | "income", row: Expense | Income, choice: "included" | "after") {
    if (lock.current || !snapshot?.financialSettings) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await saveTransactionAnalysis(direction, row.id, row.analysis?.category ?? null, row.analysis?.accountId ?? null, choice);
      setLastReview({ direction, row, anchor: snapshot.financialSettings.balanceAsOf });
      setFeedback("บันทึกแล้ว · เลือกผิดสามารถแก้การเลือกล่าสุดได้");
      try { await load(); } catch { setError("บันทึกแล้ว แต่โหลดรายการล่าสุดไม่สำเร็จ กรุณาลองอีกครั้ง"); }
    } catch (error) { setError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { lock.current = false; setBusy(false); }
  }
  async function undoLast() {
    if (lock.current || !lastReview) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const latest = await load();
      if (latest.financialSettings?.balanceAsOf !== lastReview.anchor) throw new Error("ยอดอ้างอิงเปลี่ยนแล้ว กรุณาตรวจรายการกับยอดล่าสุดอีกครั้ง");
      const row = (lastReview.direction === "expense" ? latest.expenses : latest.incomes).find(item => item.id === lastReview.row.id);
      if (!row) throw new Error("ไม่พบรายการเดิม กรุณาโหลดรายการใหม่");
      await saveTransactionAnalysis(lastReview.direction, row.id, row.analysis?.category ?? null, row.analysis?.accountId ?? null, "auto");
      setLastReview(null); setFeedback("คืนรายการกลับมาให้ตรวจใหม่แล้ว");
      try { await load(); } catch { setError("คืนการเลือกแล้ว แต่โหลดรายการไม่สำเร็จ กรุณาลองอีกครั้ง"); }
    } catch (error) { setError(error instanceof Error ? error.message : "คืนการเลือกไม่สำเร็จ"); }
    finally { lock.current = false; setBusy(false); }
  }
  const settings = snapshot?.financialSettings;
  const day = settings ? toBangkokISODate(new Date(settings.balanceAsOf)) : "";
  const accountsMode = settings?.balanceSource === "accounts";
  const rows: { direction: "expense" | "income"; row: Expense | Income; label: string; date: string }[] = snapshot && !accountsMode ? [
    ...snapshot.expenses.filter(e => e.status === "confirmed").map(row => ({ direction: "expense" as const, row, label: row.merchantName || row.category, date: row.expenseDate })),
    ...snapshot.incomes.map(row => ({ direction: "income" as const, row, label: row.incomeType, date: row.incomeDate })),
  ].filter(({ row, date }) => settings && date <= toBangkokISODate(new Date()) && !isInternalTransfer(row) && relationToBalance(row, date, settings.balanceAsOf, day) === "review") : [];
  return <><ActionFeedback message={feedback} /><PageHeader back={{ href: "/settings/finance", label: "ตั้งค่า · ข้อมูลการเงิน" }} title="ตรวจรายการเทียบยอดเงินจริง" description="แสดงเฉพาะรายการที่ยังไม่ทราบว่าเกิดก่อนหรือหลังเวลาที่ตรวจยอด" />
    {!ready ? <p role="status">กำลังตรวจสอบบัญชี…</p> : !user ? <Card><CardContent><EmptyState icon={<LockIcon className="size-6" aria-hidden="true" />} title="เข้าสู่ระบบเพื่อตรวจยอด" description="การตรวจรายการเทียบยอดเงินจริงใช้ข้อมูลในบัญชีของคุณ" action={<Link href="/login?next=/balance-review" className={buttonVariants()}>เข้าสู่ระบบ</Link>} /></CardContent></Card> : <>
      {error && <p role="alert" className="text-feedback-danger-foreground">{error} <Button variant="outline" disabled={busy} onClick={() => { setError(""); void load().catch(() => setError("โหลดไม่สำเร็จ กรุณาลองใหม่")); }}>ลองอีกครั้ง</Button></p>}
      {!snapshot && !error && <p role="status">กำลังโหลดรายการ…</p>}
      {accountsMode ? <p className="text-sm text-text-secondary">ตอนนี้ใช้ยอดรวมจากบัญชี จึงไม่ต้องตรวจจุดตัดยอดรายรายการ ถ้ามีรายการที่ยังไม่ระบุบัญชี ให้ระบุบัญชีที่ <Link href="/expenses?account=none" className="text-text-link underline">หน้ารายจ่าย</Link> หรือ <Link href="/incomes?account=none" className="text-text-link underline">หน้ารายรับ</Link></p> : null}
      {snapshot && !settings && <Card><CardContent><EmptyState icon={<DatabaseIcon className="size-6" aria-hidden="true" />} title="ยังไม่ได้ตั้งยอดเงินจริง" description="ตั้งยอดเงินจริงก่อน แล้วจึงตรวจรายการที่เกิดวันเดียวกับเวลาที่ตรวจยอด" action={<Link href="/settings/finance" className={buttonVariants()}>ตั้งยอดเงินจริง</Link>} /></CardContent></Card>}
      {settings && <SectionCard title={`เหลือตรวจ ${rows.length} รายการ`} description={`ยอดที่ตั้ง ${formatCurrency(settings.currentBalance)} ณ ${new Date(settings.balanceAsOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}`}>
        <p className="mb-2 text-sm text-text-secondary">เช่น ตรวจยอดได้ 1,000 บาทหลังซื้อกาแฟแล้ว ให้เลือก “รวมอยู่ในยอดแล้ว” สำหรับกาแฟ หากซื้อหลังจากตรวจยอด ให้เลือก “เกิดหลังยอดที่ตั้ง” ระบบจะหักต่อจาก 1,000 บาท</p>
        {rows.length === 0 && <EmptyState size="sm" variant="cleared" title="ตรวจครบแล้ว" description="ทุกรายการระบุแล้วว่ารวมอยู่ในยอดหรือไม่" action={<Link href="/" className={buttonVariants({ variant: "outline" })}>กลับไปดูเงินใช้ได้</Link>} />}
        <ul className="-my-1 divide-y">{rows.map(({ direction, row, label, date }) => <li key={direction + row.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p>{label} · {direction === "expense" ? "เงินออก" : "เงินเข้า"} {formatCurrency(row.amount)}</p><p className="text-xs text-text-secondary">{formatDate(date)}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void review(direction, row, "included")}>รวมอยู่ในยอดแล้ว</Button><Button disabled={busy} onClick={() => void review(direction, row, "after")}>เกิดหลังยอดที่ตั้ง</Button></div></li>)}</ul>
      </SectionCard>}
    </>}
    {lastReview && lastReview.anchor === settings?.balanceAsOf ? <Button className="mt-4" variant="outline" disabled={busy} onClick={() => void undoLast()}>แก้การเลือกล่าสุด · {formatCurrency(lastReview.row.amount)}</Button> : null}
  </>;
}
