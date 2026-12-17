"use client";

import { Label } from "@/components/ui/label";
import { Checkbox, Disclosure, Alert } from "@pongpakbn/ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { FieldSelect } from "@/components/shared/field-select";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { bulkDemoCategorize } from "@/lib/demo-ledger";
import { bulkCategorize, getCategoryRules, removeCategoryRule, type CategoryRule } from "@/lib/data/transaction-analysis";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { expenseCategory, incomeCategory } from "@/lib/transaction-analysis";
import type { Expense, Income } from "@/types/finance";

export function canBulkCategorize(row: Expense | Income) {
  return (!row.analysis || row.analysis.kind === "normal") && (!("status" in row) || row.status !== "cancelled");
}
export function ruleIdentity(row: Expense | Income) {
  return (row.statementOrigin?.description || ("merchantName" in row ? row.merchantName : "") || "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function BulkCategoryPanel({ direction, rows, selected, onSelect, demo, onSaved }: {
  direction: "expense" | "income"; rows: (Expense | Income)[]; selected: string[];
  onSelect: (ids: string[]) => void; demo: boolean; onSaved: (message: string) => void;
}) {
  const [category, setCategory] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [remember, setRemember] = useState(false);
  const [rules, setRules] = useState<CategoryRule[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const confirmation = useConfirmedAction();
  // Expenses have หมวด, incomes have ประเภท (the word the income form, filter and table use).
  const noun = direction === "expense" ? "หมวด" : "ประเภท";
  // "Not categorised yet" is what the user sees: the fallback bucket, not "has no saved analysis" (a row can show อาหาร without one).
  const isUncategorized = (row: Expense | Income) => (direction === "expense" ? expenseCategory(row as Expense) : incomeCategory(row as Income)) === "อื่น ๆ";
  const eligible = rows.filter(canBulkCategorize);
  const picked = eligible.filter(row => selected.includes(row.id));
  const identities = [...new Set(picked.map(ruleIdentity).filter(Boolean))];
  const canRemember = picked.length > 0 && picked.every(row => ruleIdentity(row).length > 0 && ruleIdentity(row).length <= 2000);
  async function loadRules() {
    setLoading(true); setError("");
    try { setRules((await getCategoryRules()).filter(rule => rule.direction === direction)); }
    catch { setError("โหลดกฎไม่สำเร็จ กรุณาลองใหม่"); }
    finally { setLoading(false); }
  }
  function save() {
    const ids = picked.map(row => row.id);
    const saveRules = remember && canRemember && !demo;
    confirmation.request({
      title: `ยืนยันจัด${noun}หลายรายการ`,
      description: `จัด ${ids.length} รายการเป็น “${category}”\n${noun}วิเคราะห์เดิมของรายการที่เลือกจะถูกแทนที่` +
        (saveRules ? `\nจำกฎ ${identities.length} ชื่อ สำหรับ Statement ถัดไปที่มีรายละเอียดตรงกัน:\n${identities.slice(0, 8).join("\n")}${identities.length > 8 ? "\n… และชื่ออื่นที่เลือก" : ""}` : "") +
        "\nข้อมูลต้นฉบับ บัญชี และจุดตัดยอดยังคงเดิม",
      successMessage: `จัด${noun}รายการที่เลือกเรียบร้อยแล้ว`,
      action: async () => {
        const count = demo ? bulkDemoCategorize(direction, ids, category) : await bulkCategorize(direction, ids, category, saveRules);
        onSelect([]); setRemember(false);
        onSaved(`จัด${noun} ${count} รายการเป็น ${category} แล้ว${saveRules ? " · จำกฎสำหรับ Statement ถัดไปแล้ว" : ""}`);
        if (rules !== null) void loadRules();
      },
    });
  }
  return <section aria-label={`จัด${noun}หลายรายการ`} className="py-1">
    {/* A picked row opens the panel so the action is in view; the toggle stays the user's otherwise. */}
    <Disclosure open={panelOpen || picked.length > 0} onOpenChange={setPanelOpen} summary={`จัด${noun}หลายรายการ${picked.length ? ` · เลือก ${picked.length} รายการ` : ""}`}>
      <div className="mt-3 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-medium">เลือก {picked.length} รายการ</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={confirmation.busy || !eligible.length} onClick={() => onSelect(eligible.slice(0, 500).map(row => row.id))}>เลือกทั้งหมดที่ตรงตัวกรอง{eligible.length > 500 ? " (500 รายการแรก)" : ""}</Button>
        <Button variant="outline" disabled={confirmation.busy || !eligible.some(isUncategorized)} onClick={() => onSelect(eligible.filter(isUncategorized).slice(0, 500).map(row => row.id))}>เลือกที่ยังไม่จัด{noun}</Button>
        <Button variant="ghost" disabled={!picked.length || confirmation.busy} onClick={() => onSelect([])}>ล้างที่เลือก</Button>
      </div>
    </div>
    <p className="text-caption text-text-secondary">เลือกข้ามหน้าได้ ครั้งละไม่เกิน 500 รายการ · “ยังไม่จัด{noun}” คือรายการที่แสดง{noun}เป็น “อื่น ๆ” · เว้นรายการเงินโอน เงินคืน และรายการยกเลิก</p>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="grid min-w-0 flex-1 gap-1 text-sm sm:max-w-xs"><Label htmlFor="bulk-category">{noun}ที่ต้องการ</Label><FieldSelect id="bulk-category" className="w-full" value={category} disabled={confirmation.busy} onValueChange={setCategory} emptyLabel={`เลือก${noun}`} options={(direction === "expense" ? CATEGORIES : INCOME_TYPES).map(value => ({ value, label: value }))} /></div>
      <Button variant="outline" className="shrink-0" disabled={!category || !picked.length || confirmation.busy} onClick={save}>จัด{noun} {picked.length} รายการ</Button>
    </div>
    <Checkbox label={`จำ${noun}นี้สำหรับ Statement ถัดไปที่ชื่อร้านหรือรายละเอียดตรงกัน`} checked={remember && canRemember} disabled={!canRemember || demo || confirmation.busy} onCheckedChange={value => setRemember(value === true)} />
    {picked.length > 0 && !canRemember && <p className="text-caption text-text-secondary">บางรายการไม่มีชื่อร้านหรือรายละเอียด หรือยาวเกิน 2,000 ตัวอักษร จัด{noun}ครั้งนี้ได้ แต่ยังจำกฎให้ไม่ได้</p>}
    {demo && <p className="text-caption text-text-secondary">โหมดตัวอย่างจัด{noun}หลายรายการได้ทันที ส่วนการจำกฎสำหรับ Statement ถัดไปใช้ได้เมื่อเข้าสู่ระบบ</p>}
      </div>
    </Disclosure>
    <Disclosure summary={`กฎจำ${noun}ของฉัน`} onOpenChange={open => { if (open && rules === null && !demo && !loading) void loadRules(); }}>
      <p className="mt-2 text-caption text-text-secondary">ใช้กับรายการใหม่จาก SCB ที่รายละเอียดตรงกันเท่านั้น การปิดกฎไม่เปลี่ยนรายการที่จัดไปแล้ว หากต้องการเปลี่ยนกฎ ให้เลือกชื่อเดิมและบันทึก{noun}ใหม่พร้อมจำกฎ</p>
      {loading && <p role="status">กำลังโหลดกฎ…</p>}
      {error && <Alert role="alert" tone="danger" title={error} action={<Button variant="outline" onClick={() => void loadRules()}>ลองใหม่</Button>} />}
      {rules?.length === 0 && <EmptyState size="sm" title="ยังไม่มีกฎที่บันทึกไว้" />}
      <ul className="mt-2 divide-y">{rules?.map(rule => <li key={rule.id} className="flex items-center gap-3 py-2"><p className="min-w-0 flex-1 break-words text-sm">{rule.match_text} · {rule.category}</p><Button variant="outline" disabled={confirmation.busy} onClick={() => confirmation.request({ title: `ปิดกฎจำ${noun}นี้?`, description: `${rule.match_text} · ${rule.category}\nรายการที่จัดไว้แล้วจะยังคงเดิม`, confirmLabel: "ปิดกฎ", successMessage: "ปิดกฎแล้ว", action: async () => { await removeCategoryRule(rule.id); setRules(previous => previous?.filter(item => item.id !== rule.id) ?? null); } })}>ปิดกฎ</Button></li>)}</ul>
    </Disclosure>
    {confirmation.confirmation}
  </section>;
}
