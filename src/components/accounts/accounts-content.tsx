"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/shared/date-picker";
import { Card, CardContent } from "@/components/ui/card";
import { createFinancialAccount, getFinancialAccounts, getAccountTransfers, recordAccountTransfer, removeAccountTransfer } from "@/lib/data/transaction-analysis";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import type { AccountTransfer, FinancialAccount } from "@/types/finance";

export function AccountsContent() {
  const { user, ready } = useAuth();
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [transfers, setTransfers] = useState<AccountTransfer[]>([]);
  const [error, setError] = useState(""); const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [name, setName] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [amount, setAmount] = useState(""); const [date, setDate] = useState(toBangkokISODate(new Date()));
  const [removing, setRemoving] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [a, t] = await Promise.all([getFinancialAccounts(), getAccountTransfers()]);
    setAccounts(a); setTransfers(t); setLoaded(true);
  }, []);
  // Synchronize the signed-in account with an asynchronous database read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready && user) void load().catch(() => setError("โหลดบัญชีไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและติดตั้ง migration 033")); }, [ready, user, load]);
  async function run(work: () => Promise<unknown>) {
    if (lock.current) return; lock.current = true; setBusy(true); setError("");
    try { await work(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"); }
    finally { lock.current = false; setBusy(false); }
  }
  const accountName = (id: string) => accounts.find(a => a.id === id)?.name ?? "บัญชี";
  return <>
    <PageHeader title="บัญชีและเงินโอน" description="บัญชีทั้งหมดเป็นของคุณ เงินโอนระหว่างกันจึงไม่ใช่รายรับหรือรายจ่าย" />
    <p className="mb-4 text-sm text-muted-foreground">ยอดเงินจริงในตั้งค่าคือเงินรวมทุกบัญชี หน้านี้เก็บชื่อบัญชีและรายการโอน ยังไม่แสดงยอดคงเหลือแยกบัญชี หากรายการโอนอยู่ใน Statement แล้ว ให้กด “จัดหมวด/เชื่อม” ที่รายการนั้นและเชื่อมทั้งสองขาเข้ารายการโอนเดียวกัน</p>
    {!ready ? <p role="status">กำลังตรวจสอบบัญชี…</p> : !user ? <p>เข้าสู่ระบบและเชื่อมต่อฐานข้อมูลเพื่อจัดการบัญชี <Link href="/login?next=/accounts" className="text-primary underline">เข้าสู่ระบบ</Link></p> : <>
      {error && <div role="alert" className="mb-4 text-sm text-destructive">{error} <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(load)}>ลองอีกครั้ง</Button></div>}
      {!loaded && !error && <p role="status">กำลังโหลด…</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardContent className="space-y-4 pt-5"><h2 className="font-medium">บัญชีของฉัน</h2><ul className="space-y-2">{accounts.map(a => <li key={a.id} className="rounded-md border p-3">{a.name}</li>)}</ul>
          <form onSubmit={e => { e.preventDefault(); void run(async () => { await createFinancialAccount(name); setName(""); }); }} className="flex flex-wrap gap-2"><Input aria-label="ชื่อบัญชีใหม่" placeholder="เช่น SCB ออมทรัพย์ หรือเงินสด" required maxLength={60} value={name} onChange={e => setName(e.target.value)} disabled={!loaded || busy} /><Button disabled={!loaded || busy}>เพิ่มบัญชี</Button></form>
        </CardContent></Card>
        <Card><CardContent className="space-y-4 pt-5"><h2 className="font-medium">บันทึกเงินโอนระหว่างบัญชี</h2><p className="text-xs text-muted-foreground">เก็บประวัติการโอน โดยไม่สร้างรายรับ–รายจ่ายเพิ่ม ภายหลังเชื่อมรายการจาก Statement เข้าประวัตินี้ได้</p>
          <form onSubmit={e => { e.preventDefault(); void run(async () => { await recordAccountTransfer(from, to, Number(amount), date); setAmount(""); }); }}><fieldset disabled={busy || !loaded || accounts.length < 2} className="space-y-3">
            <label className="block text-sm">จากบัญชี<select required className="mt-1 w-full rounded-md border bg-background p-2" value={from} onChange={e => setFrom(e.target.value)}><option value="">เลือกต้นทาง</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <label className="block text-sm">ไปบัญชี<select required className="mt-1 w-full rounded-md border bg-background p-2" value={to} onChange={e => setTo(e.target.value)}><option value="">เลือกปลายทาง</option>{accounts.filter(a => a.id !== from).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <label className="block text-sm">จำนวนเงิน<Input required type="number" min="0.01" max="10000000" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} /></label>
            <label className="block text-sm">วันที่โอน<DatePicker value={date} onChange={setDate} /></label><Button>บันทึกเงินโอน</Button>
          </fieldset></form>{accounts.length < 2 && <p className="text-xs text-muted-foreground">เพิ่มอย่างน้อย 2 บัญชีก่อนบันทึกเงินโอน</p>}
        </CardContent></Card>
      </div>
      <h2 className="mb-3 mt-6 font-medium">ประวัติเงินโอน ({transfers.length})</h2>
      {loaded && !transfers.length && <p className="text-sm text-muted-foreground">ยังไม่มีรายการโอน</p>}
      <ul className="space-y-3">{transfers.map(t => <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"><div><p>{accountName(t.fromAccountId)} → {accountName(t.toAccountId)}</p><p className="text-sm text-muted-foreground">{formatDate(t.date)} · {formatCurrency(t.amount)} · ขาออก {t.expenseId ? "เชื่อมแล้ว" : "ยังไม่เชื่อม"} · ขาเข้า {t.incomeId ? "เชื่อมแล้ว" : "ยังไม่เชื่อม"}</p></div>
        {removing === t.id ? <div className="space-y-2"><p className="text-sm">ยกเลิกแล้วรายการที่เคยเชื่อมจะกลับมานับเป็นรายรับ–รายจ่าย</p><Button disabled={busy} variant="destructive" onClick={() => void run(async () => { await removeAccountTransfer(t.id); setRemoving(null); })}>ยืนยันยกเลิก</Button> <Button disabled={busy} variant="outline" onClick={() => setRemoving(null)}>เก็บไว้</Button></div> : <Button variant="outline" disabled={busy} onClick={() => setRemoving(t.id)}>ยกเลิกการโอน</Button>}
      </li>)}</ul>
    </>}
  </>;
}
