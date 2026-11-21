"use client";

import { CheckIcon, LockIcon, UploadIcon } from "@pongpakbn/icons";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { Label } from "@/components/ui/label";
import { SignedAmount } from "@/components/shared/signed-amount";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { usePagination } from "@/hooks/use-pagination";
import { importStatementRows, type ImportableStatementRow } from "@/lib/data/statement-import";
import { findStatementDuplicates, type StatementDuplicates } from "@/lib/data/statement-duplicates";
import { formatCurrency, formatDate, formatSourceLabel } from "@/lib/format";
import { MAX_STATEMENT_BYTES, readStatementPdf, StatementPasswordError } from "@/lib/statements/read-pdf";
import type { StatementPreview } from "@/lib/statements/scb";

type ReviewRow = Readonly<ImportableStatementRow> & { selected: boolean; outcome?: "saved" | "duplicate" };
type Preview = StatementPreview & { fingerprint: string };

export function StatementImport() {
  const { user, ready } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [possibleDuplicates, setPossibleDuplicates] = useState<StatementDuplicates>({});
  const [keptDuplicates, setKeptDuplicates] = useState<Record<string, string>>({});
  const [checkedOwner, setCheckedOwner] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "possible" | "unselected" | "saved">("all");
  const [focusRowKey, setFocusRowKey] = useState("");
  const controller = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => { controller.current?.abort(); }, []);
  const visibleRows = rows.filter(row => filter === "all" || (filter === "possible" ? !row.outcome && !!possibleDuplicates[row.key]?.length : filter === "unselected" ? !row.outcome && !row.selected : !!row.outcome));
  const pagination = usePagination(visibleRows, `${preview?.fingerprint ?? ""}:${filter}:${focusRowKey}`, visibleRows.findIndex(row => row.key === focusRowKey));
  const selected = rows.filter(r => r.selected && !r.outcome);
  const saved = rows.filter(r => r.outcome === "saved").length;
  const duplicates = rows.filter(r => r.outcome === "duplicate").length;
  const canImport = preview?.validation?.canImport ?? false;
  const eligible = canImport ? rows.filter(r => r.direction !== "unknown" && !r.outcome) : [];
  const duplicateSignature = (matches: StatementDuplicates, key: string) =>
    (matches[key] ?? []).map(item => item.id).sort().join(",");
  const unresolvedDuplicates = selected.some(row => possibleDuplicates[row.key]?.length && keptDuplicates[row.key] !== duplicateSignature(possibleDuplicates, row.key));
  function showUnresolved(matches: StatementDuplicates) {
    const index = rows.findIndex(row => row.selected && !row.outcome && matches[row.key]?.length && keptDuplicates[row.key] !== duplicateSignature(matches, row.key));
    if (index >= 0) {
      setFilter("all"); setFocusRowKey(rows[index].key);
      pagination.setPage(Math.floor(index / pagination.pageSize) + 1);
      requestAnimationFrame(() => { reviewRef.current?.focus(); reviewRef.current?.scrollIntoView({ block: "start" }); });
    }
  }

  async function checkDuplicates() {
    if (!preview || !user || busyRef.current) return;
    busyRef.current = true; setSaving(true); setError(""); setConfirmed(false);
    try {
      setPossibleDuplicates(await findStatementDuplicates(preview.fingerprint, rows.filter(row => !row.outcome)));
      setCheckedOwner(user.id);
    } catch { setCheckedOwner(null); setError("ตรวจรายการซ้ำไม่สำเร็จ กรุณาลองตรวจอีกครั้งก่อนบันทึก"); }
    finally { busyRef.current = false; setSaving(false); }
  }

  function selectRow(key: string, selected: boolean) {
    setConfirmed(false);
    setRows(current => current.map(r => r.key === key && !r.outcome && r.direction !== "unknown" ? { ...r, selected } : r));
  }

  async function read(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busyRef.current) return;
    if (file.size > MAX_STATEMENT_BYTES) { setError("ไฟล์ใหญ่เกิน 20 MB"); return; }
    busyRef.current = true;
    setReading(true); setError(""); setPasswordError(false); setPreview(null); setRows([]); setConfirmed(false);
    setPossibleDuplicates({}); setKeptDuplicates({}); setCheckedOwner(null);
    setFilter("all"); setFocusRowKey("");
    setProgress("กำลังเปิด PDF…");
    const abort = new AbortController();
    controller.current = abort;
    const submittedPassword = password;
    setPassword(""); setShowPassword(false);
    try {
      const result = await readStatementPdf(file, submittedPassword, abort.signal, (n, total) => setProgress(`อ่านหน้า ${n} จาก ${total}`));
      if (abort.signal.aborted) return;
      setPreview(result);
      setRows(result.rows.map(r => ({ ...r, selected: false, category: "อื่น ๆ" })));
      setProgress(`อ่านแล้ว ${result.pages} หน้า พบ ${result.rows.length} รายการ`);
      if (user) {
        try {
          setPossibleDuplicates(await findStatementDuplicates(result.fingerprint, result.rows.map(row => ({ ...row, category: "อื่น ๆ" }))));
          setCheckedOwner(user.id);
        } catch { setError("อ่านไฟล์แล้ว แต่ตรวจรายการซ้ำไม่สำเร็จ กรุณาลองตรวจอีกครั้งก่อนบันทึก"); }
      }
      requestAnimationFrame(() => reviewRef.current?.focus());
    } catch (cause) {
      if (abort.signal.aborted) { setProgress("ยกเลิกการอ่านแล้ว"); return; }
      const locked = cause instanceof StatementPasswordError;
      setPasswordError(locked);
      setError(locked ? cause.message : cause instanceof Error && !/PDF|Worker|fetch|Font/i.test(cause.message) ? cause.message : "อ่าน PDF ไม่สำเร็จ ไฟล์อาจเสียหายหรือไม่รองรับ กรุณาตรวจสอบแล้วลองใหม่");
      setProgress("");
      if (locked) requestAnimationFrame(() => passwordRef.current?.focus());
    } finally {
      busyRef.current = false; setReading(false); controller.current = null;
    }
  }

  async function save() {
    if (!preview || !canImport || !user || checkedOwner !== user.id || !confirmed || unresolvedDuplicates || busyRef.current || selected.length === 0) return;
    busyRef.current = true; setSaving(true); setError("");
    try {
      // Refresh before writing: another channel may have recorded a transaction since preview.
      const latest = await findStatementDuplicates(preview.fingerprint, selected);
      setPossibleDuplicates(current => ({ ...current, ...latest }));
      if (selected.some(row => latest[row.key]?.length && keptDuplicates[row.key] !== duplicateSignature(latest, row.key))) {
        setConfirmed(false);
        showUnresolved(latest);
        setError("พบรายการที่อาจซ้ำ กรุณาเลือกข้ามหรือยืนยันเก็บทั้งคู่ก่อนบันทึก");
        return;
      }
      await importStatementRows(preview.fingerprint, selected, (key, outcome) => {
        setRows(current => current.map(r => r.key === key ? { ...r, outcome, selected: false } : r));
      });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { busyRef.current = false; setSaving(false); setConfirmed(false); }
  }

  const step = !preview ? 1 : rows.some(row => row.outcome) ? 3 : 2;

  return (
    <>
      <PageHeader title="นำเข้า Statement" description="อ่านรายการจาก PDF ของ SCB EASY แล้วเลือกบันทึกเฉพาะที่ต้องการ" />
      <ol aria-label="ขั้นตอนนำเข้า" className="mb-6 grid gap-2 sm:grid-cols-3">
        {(["เลือกไฟล์และเปิด PDF", "ตรวจรายการ", "บันทึกแล้ว"] as const).map((label, index) => {
          const state = index + 1 < step ? "done" : index + 1 === step ? "current" : "todo";
          return <li key={label} aria-current={state === "current" ? "step" : undefined} className={cn("flex min-h-12 items-center gap-3 rounded-container-md border bg-surface-card px-4 text-sm", state === "current" ? "font-medium text-text-primary" : "text-text-secondary")}>
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", state === "current" ? "bg-action-primary-default text-action-primary-foreground" : "bg-background-subtle")}>{state === "done" ? <CheckIcon className="size-4" aria-hidden="true" /> : index + 1}</span>
            {label}
          </li>;
        })}
      </ol>
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><LockIcon className="size-5" aria-hidden="true" /> เปิด Statement</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={read} className="space-y-4">
              <p className="text-sm text-text-secondary">ไฟล์และรหัสผ่านใช้เปิด PDF ในเบราว์เซอร์เท่านั้น เมื่อกดบันทึก ระบบจะส่งเฉพาะรายการที่เลือกไปยังบัญชีของคุณ</p>
              <div className="space-y-1.5">
                <Label htmlFor="statement-file">ไฟล์ PDF จาก SCB EASY</Label>
                <FileDropzone id="statement-file" accept=".pdf,application/pdf" file={file} hint="PDF ไม่เกิน 20 MB / 100 หน้า" disabled={reading || saving} onFile={picked => {
                  setFile(picked); setPassword(""); setShowPassword(false); setPasswordError(false);
                  setPreview(null); setRows([]); setError(""); setProgress(""); setConfirmed(false);
                  setPossibleDuplicates({}); setKeptDuplicates({}); setCheckedOwner(null);
                }} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="statement-password">รหัสเปิดไฟล์ PDF</Label>
                <Input ref={passwordRef} id="statement-password" type={showPassword ? "text" : "password"} autoComplete="off" spellCheck={false} value={password} onChange={e => setPassword(e.target.value)} disabled={reading || saving} aria-invalid={passwordError} aria-describedby={passwordError ? "statement-error" : "statement-password-help"} />
                <p id="statement-password-help" className="text-xs text-text-secondary">เว้นว่างได้ถ้าไฟล์ไม่ติดรหัส ใช้รหัสเปิดเอกสารที่ธนาคารแจ้ง ไม่ใช่ PIN เข้าแอป SCB EASY</p>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} disabled={reading || saving} className="size-4 accent-action-primary-default" />แสดงรหัสผ่าน</label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!file || reading || saving}><UploadIcon className="size-4" aria-hidden="true" />{reading ? "กำลังอ่าน…" : "อ่าน Statement"}</Button>
                {reading ? <Button type="button" variant="outline" onClick={() => controller.current?.abort()}>ยกเลิกการอ่าน</Button> : null}
              </div>
            </form>
          </CardContent>
        </Card>
        <p role="status" className="text-sm text-text-secondary">{progress}</p>
        {error ? <p id="statement-error" role="alert" className="rounded-container-sm bg-feedback-danger-background p-4 text-sm text-feedback-danger-foreground">{error}</p> : null}
        {preview ? (
          <>
            <div className="space-y-3">
              <h2 ref={reviewRef} tabIndex={-1} className="text-heading-sm outline-none">ตรวจสอบรายการ ({rows.length})</h2>
              <p className="text-sm text-text-secondary">รายการแสดงตามข้อมูลจาก Statement และแก้ไขไม่ได้ เลือกเฉพาะรายการที่ต้องการนำเข้า เงินโอนระหว่างบัญชีของคุณอาจไม่ใช่รายรับหรือรายจ่าย</p>
              {preview.warnings.map(w => <p key={w} className="rounded-container-sm bg-feedback-warning-background p-3 text-sm text-feedback-warning-foreground">{w}</p>)}
            </div>
            {preview.validation ? <Card><CardContent className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-heading-sm">ผลตรวจรายการ</h3>
                <StatusBadge tone={preview.validation.status === "matched" ? "success" : preview.validation.status === "mismatch" ? "danger" : "warning"}>{preview.validation.status === "matched" ? "ยอดที่ตรวจได้ตรงกัน" : preview.validation.status === "mismatch" ? "พบข้อมูลไม่ตรงกัน" : "ยังตรวจยอดได้ไม่ครบ"}</StatusBadge>
              </div>
              <p className="text-sm">พบแถวรายการ {preview.validation.detectedRows} แถว · อ่านได้ {rows.length} แถว · อ่านไม่ได้ {preview.validation.unreadRows} แถว</p>
              <p className="text-sm">ตรวจยอดคงเหลือรายแถวได้ {preview.validation.checkedBalances} แถว · ยอดไม่ตรง {preview.validation.mismatchedBalances} จุด · ยังแยกเงินเข้า–ออกไม่ได้ {preview.validation.unknownRows} แถว</p>
              <div className="grid gap-3 text-sm tabular-nums sm:grid-cols-2">
                <p>เงินเข้ารวมที่อ่านได้ {formatCurrency(preview.validation.incomeTotal)}</p>
                <p>เงินออกรวมที่อ่านได้ {formatCurrency(preview.validation.expenseTotal)}</p>
                <p>ยอดยกมา {preview.validation.openingBalance === null ? "ไม่พบในไฟล์" : formatCurrency(preview.validation.openingBalance)}</p>
                <p>ยอดยกไปตามไฟล์ {preview.validation.closingBalance === null ? "ไม่พบในไฟล์" : formatCurrency(preview.validation.closingBalance)}</p>
                <p>ยอดปลายงวดที่คำนวณได้ {preview.validation.expectedClosingBalance === null ? "ยังคำนวณไม่ได้" : formatCurrency(preview.validation.expectedClosingBalance)}</p>
              </div>
              <p className="text-xs text-text-secondary">ผลตรวจครอบคลุมข้อความและรูปแบบตารางที่ตัวอ่านรองรับ ยังต้องตรวจเทียบกับ PDF ต้นฉบับ โดยเฉพาะเมื่อไม่พบยอดยกมาหรือยอดยกไป</p>
            </CardContent></Card> : null}
            {rows.length ? <Card className="gap-0 py-0">
              <div className="border-b p-4">
                <div className="mb-3 grid gap-1 text-sm"><label htmlFor="statement-filter">แสดงรายการ</label><FieldSelect id="statement-filter" className="w-full" disabled={saving || reading} value={filter} onValueChange={value => { setFilter(value as typeof filter); setFocusRowKey(""); }} options={[{ value: "all", label: `ทั้งหมด (${rows.length})` }, { value: "possible", label: `อาจซ้ำ (${rows.filter(row => !row.outcome && possibleDuplicates[row.key]?.length).length})` }, { value: "unselected", label: `ยังไม่เลือก (${rows.filter(row => !row.outcome && !row.selected).length})` }, { value: "saved", label: `ดำเนินการแล้ว (${saved + duplicates})` }]} /></div>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-action-primary-default" disabled={saving || !eligible.length} checked={eligible.length > 0 && eligible.every(r => r.selected)} onChange={e => {
                  const checked = e.target.checked;
                  setConfirmed(false); setRows(current => current.map(r => !r.outcome && r.direction !== "unknown" ? { ...r, selected: checked } : r));
                }} />เลือกทั้งหมดที่แยกเงินเข้า–ออกได้ ({eligible.length})</label>
              </div>
              <ul className="divide-y">{pagination.rows.map(row => (
                <li key={row.key} className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <label className="flex min-h-11 min-w-11 items-start justify-center pt-1"><input type="checkbox" className="size-4 accent-action-primary-default" aria-label={`เลือกรายการ ${formatDate(row.date)} ${row.description}`} checked={row.selected} disabled={!canImport || saving || !!row.outcome || row.direction === "unknown"} onChange={e => selectRow(row.key, e.target.checked)} /></label>
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{row.description}</p><p className="text-xs text-text-secondary">{formatDate(row.date)} · หน้า {row.page}</p></div>
                    <p className={`shrink-0 text-sm font-bold tabular-nums ${row.direction === "income" ? "text-feedback-success-foreground" : row.direction === "expense" ? "text-feedback-danger-foreground" : "text-text-secondary"}`}><SignedAmount sign={row.direction === "income" ? "+" : row.direction === "expense" ? "−" : ""} amount={row.amount} /></p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={row.direction === "income" ? "success" : row.direction === "expense" ? "danger" : "warning"}>{row.direction === "income" ? "เงินเข้า" : row.direction === "expense" ? "เงินออก" : "ยังแยกเงินเข้า–ออกไม่ได้"}</StatusBadge>
                    {row.balance !== null ? <p className="text-xs text-text-secondary tabular-nums">ยอดคงเหลือ {formatCurrency(row.balance)}</p> : null}
                  </div>
                  {row.outcome ? <p className="text-sm text-feedback-success-foreground">{row.outcome === "saved" ? "บันทึกสำเร็จ" : "ข้ามรายการที่เคยนำเข้าจากไฟล์นี้แล้ว"}</p> : null}
                  {!row.outcome && possibleDuplicates[row.key]?.length ? <div className="space-y-2 rounded-container-sm bg-feedback-warning-background p-3 text-sm text-feedback-warning-foreground">
                    <p className="font-medium">อาจซ้ำกับรายการเดิม: วันที่ ทิศทางเงิน และยอดตรงกัน</p>
                    <ul className="space-y-1">{possibleDuplicates[row.key].map(item => <li key={item.id} className="break-words">{formatDate(item.date)} · {formatCurrency(item.amount)} · {item.description} · {formatSourceLabel(item.source)}</li>)}</ul>
                    <p>อาจเป็นคนละธุรกรรม ตรวจรายละเอียดก่อนเลือก</p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" disabled={saving || reading} onClick={() => selectRow(row.key, false)}>ข้ามรายการนี้</Button>
                      <Button type="button" variant="outline" disabled={saving || reading} onClick={() => {
                        setKeptDuplicates(current => ({ ...current, [row.key]: duplicateSignature(possibleDuplicates, row.key) }));
                        selectRow(row.key, true);
                      }}>เป็นคนละรายการ เก็บทั้งคู่</Button>
                    </div>
                    <p role="status">{!row.selected ? "ยังไม่เลือกรายการนี้นำเข้า" : keptDuplicates[row.key] === duplicateSignature(possibleDuplicates, row.key) ? "ยืนยันเก็บทั้งคู่แล้ว" : "กรุณาตัดสินใจเกี่ยวกับรายการที่อาจซ้ำ"}</p>
                  </div> : null}
                </li>
              ))}</ul>
              {visibleRows.length === 0 ? <EmptyState size="sm" variant="no-results" title="ไม่มีรายการในตัวกรองนี้" description="ลองเลือกการแสดงรายการแบบอื่น" /> : null}
              <TablePagination pagination={pagination} />
            </Card> : null}
            <details className="rounded-container-md border bg-surface-card p-4"><summary className="cursor-pointer text-sm font-medium">ดูข้อความต้นฉบับที่อ่านได้ ({preview.pages} หน้า)</summary><pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-sm">{preview.text}</pre></details>
            {rows.length ? <Card><CardContent className="space-y-3">
              {!user && ready ? <p className="text-sm text-text-secondary">อ่านตัวอย่างได้โดยไม่เข้าสู่ระบบ หากต้องการบันทึกให้ <Link href="/login?next=/statements" className="text-text-link underline">เข้าสู่ระบบ</Link> แล้วเลือกไฟล์อีกครั้ง</p> : null}
              <p role="status" className="text-sm">บันทึกสำเร็จ {saved} รายการ · ข้ามรายการเดิม {duplicates} รายการ · เลือกไว้ {selected.length} รายการ</p>
              <p className="text-sm tabular-nums">รายรับที่เลือก {formatCurrency(selected.filter(r => r.direction === "income").reduce((s, r) => s + r.amount, 0))} · รายจ่ายที่เลือก {formatCurrency(selected.filter(r => r.direction === "expense").reduce((s, r) => s + r.amount, 0))}</p>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-action-primary-default" checked={confirmed} disabled={saving || !selected.length} onChange={e => setConfirmed(e.target.checked)} />ตรวจสอบวันที่ จำนวนเงิน และเงินเข้า–ออกเทียบกับ PDF แล้ว</label>
              <p className="text-xs text-text-secondary">ไฟล์เดิมจะข้ามรายการที่เคยนำเข้าโดยอัตโนมัติ ส่วนรายการจากช่องทางอื่นจะแจ้งเมื่อวันที่ ทิศทางเงิน และยอดตรงกัน การตรวจนี้อาจไม่พบรายการที่ลงวันที่ต่างกัน และไม่รวมรายการที่ยกเลิก หากบันทึกสะดุดสามารถลองรายการที่เหลือต่อได้</p>
              {user && checkedOwner !== user.id ? <div className="space-y-2"><p className="text-sm text-feedback-warning-foreground">ต้องตรวจรายการซ้ำก่อนบันทึก</p><Button variant="outline" disabled={saving || reading} onClick={() => void checkDuplicates()}>ตรวจรายการซ้ำ</Button></div> : null}
              {unresolvedDuplicates ? <div className="space-y-2"><p role="status" className="text-sm text-feedback-warning-foreground">มีรายการที่อาจซ้ำในชุดที่เลือก กรุณาเลือกข้ามหรือเก็บทั้งคู่ที่รายการนั้น</p><Button variant="outline" disabled={saving || reading} onClick={() => showUnresolved(possibleDuplicates)}>ไปยังรายการที่ต้องตรวจ</Button></div> : null}
              <div className="flex flex-wrap gap-2"><Button disabled={!canImport || !user || checkedOwner !== user.id || unresolvedDuplicates || !ready || !confirmed || !selected.length || saving || reading || selected.some(r => r.direction === "unknown")} onClick={save}>{saving ? "กำลังตรวจและบันทึก…" : `บันทึก ${selected.length} รายการ`}</Button><Link href="/expenses" className={buttonVariants({ variant: "outline" })}>ดูรายจ่าย</Link><Link href="/incomes" className={buttonVariants({ variant: "outline" })}>ดูรายรับ</Link></div>
            </CardContent></Card> : null}
          </>
        ) : null}
      </div>
    </>
  );
}
