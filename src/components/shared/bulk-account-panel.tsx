"use client";

import { Label } from "@/components/ui/label";
import { Disclosure } from "@pongpakbn/ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { accountOptionLabel } from "@/lib/account-kinds";
import { bulkDemoSetAccount } from "@/lib/demo-ledger";
import { bulkSetAccount } from "@/lib/data/transaction-analysis";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import type { Expense, FinancialAccount, Income } from "@/types/finance";

/** Sets the account of the selected entries. Shares the row selection with the category panel. */
export function BulkAccountPanel({ direction, rows, selected, onSelect, accounts, demo, onSaved }: {
  direction: "expense" | "income"; rows: (Expense | Income)[]; selected: string[]; onSelect: (ids: string[]) => void;
  accounts: FinancialAccount[]; demo: boolean; onSaved: (message: string) => void;
}) {
  const [accountId, setAccountId] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const confirmation = useConfirmedAction();
  const eligible = rows.filter(canBulkCategorize);
  const picked = eligible.filter(row => selected.includes(row.id));
  const target = accounts.find(a => a.id === accountId);
  const missing = eligible.filter(row => !row.analysis?.accountId);
  if (!accounts.length) return null;
  function save() {
    const ids = picked.map(row => row.id);
    confirmation.request({
      title: "ยืนยันระบุบัญชีหลายรายการ",
      description: `ระบุ ${ids.length} รายการเป็นบัญชี “${target?.name ?? ""}”\nบัญชีเดิมของรายการที่เลือกจะถูกแทนที่ หมวด วันที่ ยอดเงิน และจุดตัดยอดยังคงเดิม`,
      successMessage: "ระบุบัญชีเรียบร้อยแล้ว",
      action: async () => {
        const count = demo ? bulkDemoSetAccount(direction, ids, accountId) : await bulkSetAccount(direction, ids, accountId);
        onSelect([]);
        onSaved(`ระบุบัญชี ${target?.name ?? ""} ให้ ${count} รายการแล้ว`);
      },
    });
  }
  return <section aria-label="ระบุบัญชีหลายรายการ" className="py-1">
    {/* A picked row opens the panel so the action is in view; the toggle stays the user's otherwise. */}
    <Disclosure open={panelOpen || picked.length > 0} onOpenChange={setPanelOpen} summary={`ระบุบัญชีหลายรายการ${picked.length ? ` · เลือก ${picked.length} รายการ` : ""}`}>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">เลือก {picked.length} รายการ</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={confirmation.busy || !missing.length} onClick={() => onSelect(missing.slice(0, 500).map(row => row.id))}>เลือกที่ยังไม่ระบุบัญชี ({missing.length})</Button>
            <Button variant="ghost" disabled={!picked.length || confirmation.busy} onClick={() => onSelect([])}>ล้างที่เลือก</Button>
          </div>
        </div>
        <p className="text-caption text-text-secondary">รายการจาก Statement ไม่ได้เก็บว่ามาจากบัญชีไหน กรองตามเดือนหรือคำค้น เลือกทั้งหมด แล้วระบุบัญชี ครั้งละไม่เกิน 500 รายการ เว้นรายการเงินโอน เงินคืน และรายการยกเลิก</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid min-w-0 flex-1 gap-1 text-sm sm:max-w-xs"><Label htmlFor="bulk-account">บัญชีที่ต้องการ</Label>
            <FieldSelect id="bulk-account" className="w-full" value={accountId} disabled={confirmation.busy} onValueChange={setAccountId} emptyLabel="เลือกบัญชี" options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} /></div>
          <Button variant="outline" className="shrink-0" disabled={!accountId || !picked.length || confirmation.busy} onClick={save}>ระบุบัญชี {picked.length} รายการ</Button>
        </div>
        {demo ? <p className="text-caption text-text-secondary">โหมดตัวอย่าง: ระบุบัญชีหลายรายการได้ทันที (รีเซ็ตเมื่อรีโหลดหน้า)</p> : null}
      </div>
    </Disclosure>
    {confirmation.confirmation}
  </section>;
}
