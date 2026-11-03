"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { loadFinanceSnapshot, type FinanceSnapshot } from "@/lib/data/dashboard-core";
import { saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { toBangkokISODate } from "@/lib/finance-calc";
import { isInternalTransfer, relationToBalance } from "@/lib/transaction-analysis";
import { formatCurrency } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";

export function BalanceReviewContent() {
  const confirmation = useConfirmedAction(); const [feedback, setFeedback] = useState("");
  const { ready, user } = useAuth(); const [snapshot, setSnapshot] = useState<FinanceSnapshot | null>(null);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const load = useCallback(async () => { const client = getSupabaseBrowserClient(); if (!client) throw new Error("กรุณาเชื่อมต่อฐานข้อมูลก่อน"); const now = new Date(); setSnapshot(await loadFinanceSnapshot(client, null, toBangkokISODate(now).slice(0, 7) + "-01", now)); }, []);
  // Synchronize the signed-in account with an asynchronous database read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready && user) void load().catch(() => setError("โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและ migration 033")); }, [ready, user, load]);
  function review(direction: "expense" | "income", row: Expense | Income, choice: "included" | "after") {
    if (lock.current) return;
    confirmation.request({ title: "ยืนยันจุดตัดยอด", description: formatCurrency(row.amount) + " · " + (choice === "included" ? "รวมอยู่ในยอดแล้ว" : "เกิดหลังยอดที่ตั้ง"), successMessage: "บันทึกจุดตัดยอดแล้ว", action: async () => {
      lock.current = true; setBusy(true); setError("");
      try { await saveTransactionAnalysis(direction, row.id, row.analysis?.category ?? null, row.analysis?.accountId ?? null, choice); setFeedback("บันทึกจุดตัดยอดแล้ว"); try { await load(); } catch { setError("บันทึกสำเร็จแล้ว แต่โหลดรายการล่าสุดไม่สำเร็จ กรุณาลองอีกครั้ง"); } }
      finally { lock.current = false; setBusy(false); }
    } });
  }
  const settings = snapshot?.financialSettings;
  const day = settings ? toBangkokISODate(new Date(settings.balanceAsOf)) : "";
  const rows: { direction: "expense" | "income"; row: Expense | Income; label: string; date: string }[] = snapshot ? [
    ...snapshot.expenses.filter(e => e.status === "confirmed").map(row => ({ direction: "expense" as const, row, label: row.merchantName || row.category, date: row.expenseDate })),
    ...snapshot.incomes.map(row => ({ direction: "income" as const, row, label: row.incomeType, date: row.incomeDate })),
  ].filter(({ row, date }) => settings && date <= toBangkokISODate(new Date()) && !isInternalTransfer(row) && relationToBalance(row, date, settings.balanceAsOf, day) === "review") : [];
  return <><ActionFeedback message={feedback} /><PageHeader title="ตรวจจุดตัดยอดเงินจริง" description="ระบุว่ารายการในวันเดียวกับยอดที่ตั้ง รวมอยู่ในยอดนั้นแล้วหรือเกิดขึ้นภายหลัง" />
    <p className="mb-4 text-sm text-muted-foreground">เวลานำเข้าไฟล์ไม่ใช่เวลาที่เกิดรายการ จึงต้องตรวจรายการที่ไม่มีเวลาจริงก่อนคำนวณเงินใช้ได้ การเลือกนี้เก็บแยกจากต้นฉบับ Statement</p>
    {!ready ? <p role="status">กำลังตรวจสอบบัญชี…</p> : !user ? <Link href="/login?next=/balance-review" className="text-primary underline">เข้าสู่ระบบเพื่อตรวจยอด</Link> : <>
      {error && <p role="alert" className="text-destructive">{error} <Button variant="outline" disabled={busy} onClick={() => { setError(""); void load().catch(() => setError("โหลดไม่สำเร็จ กรุณาลองใหม่")); }}>ลองอีกครั้ง</Button></p>}
      {!snapshot && !error && <p role="status">กำลังโหลดรายการ…</p>}
      {snapshot && !settings && <Link href="/settings" className="text-primary underline">ตั้งยอดเงินจริงก่อนเริ่มตรวจ</Link>}
      {settings && <><p className="mb-4">ยอดที่ตั้ง {formatCurrency(settings.currentBalance)} ณ {new Date(settings.balanceAsOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · เหลือตรวจ {rows.length} รายการ</p>
        {rows.length === 0 && <p>ตรวจครบแล้ว <Link href="/" className="text-primary underline">กลับไปดูเงินใช้ได้</Link></p>}
        <ul className="space-y-3">{rows.map(({ direction, row, label, date }) => <li key={direction + row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"><div><p>{label} · {direction === "expense" ? "เงินออก" : "เงินเข้า"} {formatCurrency(row.amount)}</p><p className="text-xs text-muted-foreground">{date}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void review(direction, row, "included")}>รวมอยู่ในยอดแล้ว</Button><Button disabled={busy} onClick={() => void review(direction, row, "after")}>เกิดหลังยอดที่ตั้ง</Button></div></li>)}</ul>
      </>}
    </>}
    {confirmation.confirmation}
  </>;
}
