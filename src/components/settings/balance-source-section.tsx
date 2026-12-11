"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { accountsTotal, type AccountsTotal } from "@/lib/account-activity";
import { getExpenses } from "@/lib/data/expenses";
import { getIncomes } from "@/lib/data/incomes";
import { updateBalanceSource } from "@/lib/data/financial-settings";
import { getAccountTransfers, getFinancialAccounts } from "@/lib/data/transaction-analysis";
import { todayInBangkok } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { BalanceSource } from "@/types/finance";

/**
 * Chooses whether Safe-to-Spend uses the balance typed in below or the total of the accounts. The user switches
 * on purpose, after seeing both numbers: it is never changed behind their back, and the typed balance is kept.
 */
export function BalanceSourceSection({ source, manualBalance, onChanged }: { source: BalanceSource; manualBalance: number | null; onChanged: () => void }) {
  const [total, setTotal] = useState<AccountsTotal | "loading" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    (async () => {
      const accounts = await getFinancialAccounts();
      if (!accounts.some(a => !a.archivedAt)) return { status: "none" } as AccountsTotal;
      const quick = accountsTotal(accounts, [], [], [], todayInBangkok());
      if (quick.status !== "ready") return quick;
      const [expenses, incomes, transfers] = await Promise.all([getExpenses("all"), getIncomes(), getAccountTransfers()]);
      return accountsTotal(accounts, expenses, incomes, transfers, todayInBangkok());
    })().then(value => { if (active) setTotal(value); }, () => { if (active) setTotal("error"); });
    return () => { active = false; };
  }, [source]);
  async function choose(next: BalanceSource) {
    if (busy) return;
    setBusy(true); setError("");
    try { await updateBalanceSource(next); notify.success(next === "accounts" ? "ใช้ยอดรวมจากบัญชีแล้ว" : "ใช้ยอดที่กรอกเองแล้ว"); onChanged(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "เปลี่ยนแหล่งยอดเงินไม่สำเร็จ กรุณาลองใหม่"); }
    finally { setBusy(false); }
  }
  const ready = typeof total === "object" && total.status === "ready" ? total : null;
  const blocked = typeof total === "object" && total.status === "missing"
    ? `ตั้งยอดตั้งต้นอีก ${total.missing.length} บัญชี: ${total.missing.map(a => a.name).join(", ")}`
    : typeof total === "object" && total.status === "none" ? "ยังไม่มีบัญชี เพิ่มบัญชีและตั้งยอดตั้งต้นก่อน" : total === "error" ? "โหลดยอดบัญชีไม่สำเร็จ" : null;
  return <SettingsSection title="แหล่งยอดเงิน" description="เลือกว่าเงินที่ใช้ได้จะคำนวณจากยอดที่คุณกรอกเอง หรือจากยอดรวมของบัญชีทั้งหมด">
    <div className="space-y-3 text-sm">
      <p>ตอนนี้ใช้: <span className="font-medium">{source === "accounts" ? "ยอดรวมจากบัญชี" : "ยอดที่กรอกเอง"}</span></p>
      {ready ? <div className="rounded-container-sm border p-3 tabular-nums">
        <p>ยอดที่กรอกเอง (คำนวณถึงตอนนี้) {manualBalance == null ? "—" : formatCurrency(manualBalance)}</p>
        <p>ยอดรวมจากบัญชี {ready.accounts} บัญชี {formatCurrency(ready.total)}</p>
        {manualBalance != null ? <p className="text-text-secondary">ต่างกัน {formatCurrency(Math.abs(ready.total - manualBalance))}</p> : null}
      </div> : null}
      {ready && ready.ambiguous > 0 ? <p className="text-feedback-warning-foreground">มี {ready.ambiguous} รายการที่ยังไม่ระบุบัญชีและวันที่อยู่ระหว่างวันตั้งยอดของบัญชี จึงยังไม่นับในยอดรวม <Link href="/expenses?account=none" className="underline">ระบุบัญชี</Link></p> : null}
      {blocked && source === "manual" ? <p className="text-text-secondary">{blocked} <Link href="/accounts" className="text-text-link underline">ไปที่หน้าบัญชี</Link></p> : null}
      {error ? <p role="alert" className="text-feedback-danger-foreground">{error}</p> : null}
      {source === "manual"
        ? <Button type="button" variant="outline" disabled={busy || !ready} onClick={() => void choose("accounts")}>{busy ? "กำลังบันทึก…" : "ใช้ยอดรวมจากบัญชี"}</Button>
        : <Button type="button" variant="outline" disabled={busy} onClick={() => void choose("manual")}>{busy ? "กำลังบันทึก…" : "กลับไปใช้ยอดที่กรอกเอง"}</Button>}
    </div>
  </SettingsSection>;
}
