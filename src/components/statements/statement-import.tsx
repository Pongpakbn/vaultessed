"use client";

import { CardsIcon, CheckIcon, CopyIcon, InfoIcon, LockIcon, UploadIcon } from "@pongpakbn/icons";
import { Checkbox, Disclosure, SignedAmount, FileDropzone, Alert } from "@pongpakbn/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LockedLink as Link, useLockNavigation } from "@/components/layout/navigation-lock";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatementPinDialog } from "./statement-pin-dialog";
import { BlockingProgressDialog } from "./blocking-progress-dialog";
import { StatementAccountDialog } from "./statement-account-dialog";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { EmptyState } from "@/components/shared/empty-state";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { usePagination } from "@/hooks/use-pagination";
import { useTransferSuggestions } from "@/hooks/use-transfer-suggestions";
import { transferSuggestionCount } from "@/lib/transfer-matching";
import { importStatementRows, type ImportableStatementRow } from "@/lib/data/statement-import";
import { findStatementDuplicates, type StatementDuplicates } from "@/lib/data/statement-duplicates";
import { formatCurrency, formatDate, formatSourceLabel } from "@/lib/format";
import { MAX_STATEMENT_BYTES, readStatementPdf, StatementPasswordError } from "@/lib/statements/read-pdf";
import type { StatementPreview } from "@/lib/statements/scb";
import { createFinancialAccount, getFinancialAccounts, updateFinancialAccount } from "@/lib/data/transaction-analysis";
import { accountOptionLabel, accountsMatchingStatement, hasStatementAccount } from "@/lib/account-kinds";
import { addDemoAccount, getDemoAccounts, updateDemoAccount } from "@/lib/demo-accounts";
import type { FinancialAccount } from "@/types/finance";
import { suggestCategory } from "@/lib/statements/suggest-category";

type ReviewRow = Readonly<ImportableStatementRow> & { selected: boolean; outcome?: "saved" | "duplicate" };
type Preview = StatementPreview & { fingerprint: string };

export function StatementImport() {
  const { user, ready, authConfigured } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  const [failureCount, setFailureCount] = useState(0);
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
  // null until read; a failed read stays null so it is never reported as "you have no account".
  const [loadedAccounts, setLoadedAccounts] = useState<FinancialAccount[] | null>(null);
  const [accountsFailed, setAccountsFailed] = useState(false);
  // The account the user picked by hand; null means "follow the automatic match".
  const [pickedAccountId, setPickedAccountId] = useState<string | null>(null);
  const [changingAccount, setChangingAccount] = useState(false);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);
  // The file whose "which account?" prompt the user closed, so it does not reopen by itself for that file.
  const [dismissedPrompt, setDismissedPrompt] = useState("");
  const controller = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const reviewRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => { controller.current?.abort(); }, []);
  // A statement needs a bank account to belong to, so the upload waits for one. Signed out (with sign-in
  // available) there are no accounts to check, and reading a preview stays open.
  const hasAccounts = !!user || !authConfigured;
  const fetchAccounts = useCallback(async () => (user ? await getFinancialAccounts() : getDemoAccounts()).filter(a => !a.archivedAt), [user]);
  const loadAccounts = useCallback(async (): Promise<FinancialAccount[]> => {
    const list = await fetchAccounts();
    setLoadedAccounts(list); setAccountsFailed(false);
    return list;
  }, [fetchAccounts]);
  useEffect(() => {
    if (!ready || !hasAccounts) return;
    let active = true;
    fetchAccounts().then(
      list => { if (active) { setLoadedAccounts(list); setAccountsFailed(false); } },
      () => { if (active) setAccountsFailed(true); },
    );
    return () => { active = false; };
  }, [ready, hasAccounts, fetchAccounts]);
  const accounts = useMemo(() => loadedAccounts ?? [], [loadedAccounts]);
  // Matched on number + bank + kind from whatever has loaded so far, so an account list that arrives after the file
  // was read still finds its match (nothing is decided once, inside the read).
  const matches = useMemo(() => preview ? accountsMatchingStatement(accounts, { last4: preview.accountLast4, bank: preview.bank, kind: preview.kind }) : [], [accounts, preview]);
  const autoAccount = matches.length === 1 ? matches[0] : null;
  const accountId = pickedAccountId && accounts.some(a => a.id === pickedAccountId) ? pickedAccountId : autoAccount?.id ?? "";
  const chosenAccount = accounts.find(a => a.id === accountId) ?? null;
  const bankLabel = preview?.bank ?? "SCB";
  const checkingAccounts = !ready || (hasAccounts && !loadedAccounts && !accountsFailed);
  const needsBankAccount = ready && hasAccounts && !!loadedAccounts && !hasStatementAccount(loadedAccounts);
  const visibleRows = rows.filter(row => filter === "all" || (filter === "possible" ? !row.outcome && !!possibleDuplicates[row.key]?.length : filter === "unselected" ? !row.outcome && !row.selected : !!row.outcome));
  const pagination = usePagination(visibleRows, `${preview?.fingerprint ?? ""}:${filter}:${focusRowKey}`, visibleRows.findIndex(row => row.key === focusRowKey));
  const selected = rows.filter(r => r.selected && !r.outcome);
  const saved = rows.filter(r => r.outcome === "saved").length;
  // Counted again each time more rows are saved, so the link says how many guesses are waiting.
  const transferHints = useTransferSuggestions();
  const reloadHints = transferHints.reload;
  useEffect(() => { if (saved > 0) reloadHints(); }, [saved, reloadHints]);
  const hintCount = transferHints.status === "ready" ? transferSuggestionCount(transferHints.suggestions) : 0;
  const duplicates = rows.filter(r => r.outcome === "duplicate").length;
  // The month of the newest saved row, as the ?month= the expense list takes (first day of the month).
  const savedMonth = `${rows.filter(r => r.outcome === "saved").map(r => r.date).sort().at(-1)?.slice(0, 7) ?? ""}-01`;
  const canImport = preview?.validation?.canImport ?? false;
  // Reading or writing: nothing may navigate away. Reviewing rows that are not yet handled: leaving asks first.
  const unsavedRows = !!preview && rows.some(r => !r.outcome);
  useLockNavigation(reading || saving ? "hard" : unsavedRows ? "confirm" : "none");
  const leave = useConfirmedAction();
  const eligible = canImport ? rows.filter(r => r.direction !== "unknown" && !r.outcome) : [];
  const duplicateSignature = (matches: StatementDuplicates, key: string) =>
    (matches[key] ?? []).map(item => item.id).sort().join(",");
  const selectedPossibleDuplicates = rows.filter(row => !row.outcome && row.selected && possibleDuplicates[row.key]?.length).length;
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
      setPossibleDuplicates(await findStatementDuplicates(preview.fingerprint, rows.filter(row => !row.outcome), preview.bank));
      setCheckedOwner(user.id);
    } catch { setCheckedOwner(null); setError("ตรวจรายการซ้ำไม่สำเร็จ กรุณาลองตรวจอีกครั้งก่อนบันทึก"); }
    finally { busyRef.current = false; setSaving(false); }
  }

  function selectRow(key: string, selected: boolean) {
    setConfirmed(false);
    setRows(current => current.map(r => r.key === key && !r.outcome && r.direction !== "unknown" ? { ...r, selected } : r));
  }

  // One click for the common case: the file overlaps what is already saved, so leave out every row flagged as a possible duplicate.
  function skipAllPossibleDuplicates() {
    setConfirmed(false);
    setRows(current => current.map(r => !r.outcome && possibleDuplicates[r.key]?.length ? { ...r, selected: false } : r));
  }

  function resetAll() {
    setFile(null); setUnlockError(""); setUnlockOpen(false); setFailureCount(0);
    setPreview(null); setRows([]); setError(""); setProgress(""); setConfirmed(false);
    setPossibleDuplicates({}); setKeptDuplicates({}); setCheckedOwner(null);
    setPickedAccountId(null); setChangingAccount(false); setSaveProgress(null);
  }
  /** Throwing away rows that were read but not saved asks first. */
  function requestReset() {
    if (!unsavedRows) { resetAll(); return; }
    leave.request({ title: "อ่านไฟล์อื่น?", description: "รายการที่ยังไม่ได้บันทึกจะหายไป และต้องเลือกไฟล์กับใส่รหัสใหม่อีกครั้ง", confirmLabel: "อ่านไฟล์อื่น", destructive: true, action: resetAll });
  }

  async function runRead(submittedPassword: string, target: File | null = file) {
    if (!target || busyRef.current) return;
    if (target.size > MAX_STATEMENT_BYTES) { setUnlockOpen(false); setError("ไฟล์ใหญ่เกิน 20 MB"); return; }
    busyRef.current = true;
    setReading(true); setError(""); setUnlockError(""); setPreview(null); setRows([]); setConfirmed(false);
    setPossibleDuplicates({}); setKeptDuplicates({}); setCheckedOwner(null);
    setFilter("all"); setFocusRowKey(""); setPickedAccountId(null); setChangingAccount(false);
    setProgress("กำลังเปิด PDF…");
    const abort = new AbortController();
    controller.current = abort;
    try {
      const result = await readStatementPdf(target, submittedPassword, abort.signal, (n, total) => setProgress(`อ่านหน้า ${n}/${total}`));
      if (abort.signal.aborted) return;
      setUnlockOpen(false);
      setPreview(result);
      // Rows with a known direction start selected when the statement's own totals check out; possible duplicates are
      // taken back out below, once they are known.
      const clean = result.validation?.status === "matched" && result.validation.canImport;
      setRows(result.rows.map(r => ({ ...r, selected: clean && r.direction !== "unknown", category: suggestCategory(r) })));
      setProgress(`อ่านแล้ว ${result.pages} หน้า พบ ${result.rows.length} รายการ`);
      if (user) {
        try {
          const found = await findStatementDuplicates(result.fingerprint, result.rows.map(row => ({ ...row, category: suggestCategory(row) })), result.bank);
          setPossibleDuplicates(found);
          setRows(current => current.map(r => found[r.key]?.length ? { ...r, selected: false } : r));
          setCheckedOwner(user.id);
        } catch { setError("อ่านไฟล์แล้ว แต่ตรวจรายการซ้ำไม่สำเร็จ กรุณาลองตรวจอีกครั้งก่อนบันทึก"); }
      }
      requestAnimationFrame(() => reviewRef.current?.focus());
    } catch (cause) {
      if (abort.signal.aborted) { setUnlockOpen(false); setProgress("ยกเลิกการอ่านแล้ว"); return; }
      setProgress("");
      if (cause instanceof StatementPasswordError) {
        // The file asked for a password: ask for it. A rejected attempt keeps the dialog open to retry right away.
        setUnlockError(submittedPassword ? cause.message : ""); setFailureCount(n => n + 1); setUnlockOpen(true);
      } else {
        setUnlockOpen(false);
        setError(cause instanceof Error && !/PDF|Worker|fetch|Font/i.test(cause.message) ? cause.message : "อ่าน PDF ไม่สำเร็จ ไฟล์อาจเสียหายหรือไม่รองรับ กรุณาตรวจสอบแล้วลองใหม่");
      }
    } finally {
      busyRef.current = false; setReading(false); controller.current = null;
    }
  }

  async function save() {
    if (!preview || !canImport || !user || !accountId || checkedOwner !== user.id || !confirmed || unresolvedDuplicates || busyRef.current || selected.length === 0) return;
    busyRef.current = true; setSaving(true); setError(""); setSaveProgress(null);
    try {
      // Refresh before writing: another channel may have recorded a transaction since preview.
      const latest = await findStatementDuplicates(preview.fingerprint, selected, preview.bank);
      setPossibleDuplicates(current => ({ ...current, ...latest }));
      if (selected.some(row => latest[row.key]?.length && keptDuplicates[row.key] !== duplicateSignature(latest, row.key))) {
        setConfirmed(false);
        showUnresolved(latest);
        setError("พบรายการที่อาจซ้ำ กรุณาเลือกข้ามหรือยืนยันเก็บทั้งคู่ก่อนบันทึก");
        return;
      }
      await importStatementRows(preview.fingerprint, selected, (key, outcome) => {
        setRows(current => current.map(r => r.key === key ? { ...r, outcome, selected: false } : r));
      }, accountId, preview.bank ?? "SCB", (done, total) => setSaveProgress({ done, total }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { busyRef.current = false; setSaving(false); setConfirmed(false); setSaveProgress(null); }
  }

  async function createStatementAccount(name: string): Promise<string> {
    const details = { name, kind: "bank" as const, institution: bankLabel, numberLast4: preview?.accountLast4 ?? null };
    if (user) await createFinancialAccount(details); else addDemoAccount(details);
    const made = (await loadAccounts()).find(a => a.name === name);
    if (!made) throw new Error("สร้างบัญชีแล้ว แต่หาบัญชีที่สร้างไม่พบ กรุณาเลือกจากรายการบัญชี");
    return made.id;
  }
  async function attachStatementNumber(id: string): Promise<string> {
    const account = accounts.find(a => a.id === id);
    if (!account) throw new Error("ไม่พบบัญชีนี้ กรุณาเลือกใหม่");
    const details = { name: account.name, kind: account.kind ?? "bank", institution: account.institution ?? bankLabel, numberLast4: preview?.accountLast4 ?? account.numberLast4 ?? null, statementDay: account.statementDay ?? null, dueDay: account.dueDay ?? null };
    if (user) await updateFinancialAccount(id, details); else updateDemoAccount(id, details);
    await loadAccounts();
    return id;
  }
  // No account fits the file: offer to create or link one right away (until the user closes it for this file).
  const promptForAccount = !!preview && !!user && !!loadedAccounts && !reading && matches.length === 0 && !pickedAccountId && dismissedPrompt !== preview.fingerprint;

  return (
    <>
      <PageHeader title="นำเข้า Statement" tabs={<SectionNavigation />} description="อ่านรายการจาก PDF ของ SCB EASY แล้วเลือกบันทึกเฉพาะที่ต้องการ" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0 space-y-6">
        {needsBankAccount ? (
          <Card>
            <CardContent>
              <EmptyState title="ต้องมีบัญชีธนาคารก่อนนำเข้า" description="เพิ่มบัญชีธนาคารที่หน้าบัญชี แล้วกลับมาเลือกไฟล์ Statement" action={<Link href="/wallet?view=manage" className={buttonVariants({})}>เพิ่มบัญชี</Link>} />
            </CardContent>
          </Card>
        ) : preview && file && !reading ? (
          // After reading, the file card shrinks to one row so the review starts near the top.
          <Card>
            <CardContent className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <LockIcon className="size-5 shrink-0 text-text-secondary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-text-secondary">อ่านแล้ว {preview.pages} หน้า · พบ {rows.length} รายการ</p>
                </div>
              </div>
              <Button type="button" variant="outline" disabled={saving} onClick={requestReset}>อ่านไฟล์อื่น</Button>
            </CardContent>
          </Card>
        ) : (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><LockIcon className="size-5" aria-hidden="true" /> เปิด Statement</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="statement-file">ไฟล์ PDF จาก SCB EASY</Label>
                <FileDropzone id="statement-file" accept=".pdf,application/pdf" file={file} hint="PDF ไม่เกิน 20 MB / 100 หน้า" disabled={checkingAccounts || reading || saving} onFileChange={picked => {
                  setFile(picked); setUnlockError("");
                  setPreview(null); setRows([]); setError(""); setProgress(""); setConfirmed(false);
                  setPossibleDuplicates({}); setKeptDuplicates({}); setCheckedOwner(null);
                  // Try it without a password first; the password dialog opens only if the file asks for one.
                  if (picked) void runRead("", picked);
                }} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant={preview ? "outline" : "default"} disabled={!file || reading || saving} onClick={() => void runRead("")}><UploadIcon className="size-4" aria-hidden="true" />{reading ? "กำลังอ่าน…" : "อ่าน Statement"}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
        )}
        <StatementPinDialog open={unlockOpen && !!file} fileName={file?.name ?? ""} reading={reading} progress={progress} error={unlockError} failureCount={failureCount}
          onOpenChange={setUnlockOpen} onSubmit={pw => void runRead(pw)} />
        {/* Reading without the password dialog (most files) and saving block the page with their own progress. */}
        <BlockingProgressDialog open={reading && !unlockOpen} title="กำลังอ่าน Statement" message={progress || "กำลังเปิด PDF…"} onCancel={() => controller.current?.abort()} />
        <BlockingProgressDialog open={saving} title="กำลังบันทึก Statement" message={saveProgress ? `กำลังบันทึก ${saveProgress.done} / ${saveProgress.total} รายการ` : "กำลังตรวจรายการซ้ำก่อนบันทึก…"} value={saveProgress ? Math.round(saveProgress.done / saveProgress.total * 100) : null} />
        {leave.confirmation}
        {(accountDialogOpen || promptForAccount) && preview ? <StatementAccountDialog bank={bankLabel} last4={preview.accountLast4} canCreate={matches.length === 0}
          candidates={accounts.filter(a => (a.kind ?? "bank") === "bank" && (!preview.accountLast4 || !a.numberLast4))}
          onClose={() => { setAccountDialogOpen(false); setDismissedPrompt(preview.fingerprint); }} onCreate={createStatementAccount} onAttach={attachStatementNumber}
          onResolved={id => { setPickedAccountId(id); setChangingAccount(false); }} /> : null}
        {/* Stays in the DOM so the result is announced; visually the compact file card shows it once read. */}
        <p role="status" className={preview && !reading ? "sr-only" : "text-sm text-text-secondary"}>{progress}</p>
        {error ? <Alert id="statement-error" role="alert" tone="danger" title={error} /> : null}
        {preview ? (
          <>
            <div className="space-y-3">
              {/* wds-allow: focused only by script after reading, never reachable by Tab, so it needs no ring */}
              <h2 ref={reviewRef} tabIndex={-1} className="text-heading-sm outline-none">ตรวจสอบรายการ ({rows.length})</h2>
              <p className="text-sm text-text-secondary">รายการแสดงตามข้อมูลจาก Statement และแก้ไขไม่ได้ เลือกเฉพาะรายการที่ต้องการนำเข้า เงินโอนระหว่างบัญชีของคุณอาจไม่ใช่รายรับหรือรายจ่าย</p>
              {preview.warnings.map(w => <p key={w} className="rounded-container-sm bg-feedback-warning-background p-3 text-sm text-feedback-warning-foreground">{w}</p>)}
            </div>
            {user ? <Card><CardContent className="space-y-3">
              {chosenAccount && !changingAccount ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <CheckIcon className="size-4 shrink-0 text-feedback-success-foreground" aria-hidden="true" />
                    <p className="min-w-0 text-sm font-medium"><span className="break-words">{accountOptionLabel(chosenAccount)}</span> <span className="font-normal text-text-secondary">— {!pickedAccountId && autoAccount ? "จับคู่อัตโนมัติ" : "เลือกเอง"}</span></p>
                  </div>
                  <Button type="button" variant="outline" size="sm" disabled={saving || reading} onClick={() => setChangingAccount(true)}>เปลี่ยน</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="statement-account">Statement นี้เป็นของบัญชี</Label>
                    <FieldSelect id="statement-account" className="w-full sm:max-w-sm" disabled={saving || reading} value={accountId} onValueChange={id => { setPickedAccountId(id); setChangingAccount(false); }} placeholder="เลือกบัญชี" options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={saving || reading} onClick={() => setAccountDialogOpen(true)}><CardsIcon className="size-4" aria-hidden="true" />สร้างหรือผูกบัญชี</Button>
                    {changingAccount && chosenAccount ? <Button type="button" variant="ghost" size="sm" onClick={() => setChangingAccount(false)}>ยกเลิก</Button> : null}
                  </div>
                  {!accountId ? <p role="status" className="text-sm text-feedback-warning-foreground">ต้องระบุบัญชีก่อนบันทึก</p> : null}
                </div>
              )}
              <p className="text-xs text-text-secondary">{statementAccountHint(preview.accountLast4, bankLabel, matches.length)}</p>
            </CardContent></Card> : null}
            {preview.validation ? <div className="text-sm"><Disclosure summary={<span className="flex flex-wrap items-center justify-between gap-2"><span className="flex flex-wrap items-center gap-2 font-medium">ผลตรวจรายการ <StatusBadge tone={preview.validation.status === "matched" ? "success" : preview.validation.status === "mismatch" ? "danger" : "warning"}>{preview.validation.status === "matched" ? "ยอดที่ตรวจได้ตรงกัน" : preview.validation.status === "mismatch" ? "พบข้อมูลไม่ตรงกัน" : "ยังตรวจยอดได้ไม่ครบ"}</StatusBadge></span>
                <span className="text-xs tabular-nums text-text-secondary">อ่านได้ {rows.length}/{preview.validation.detectedRows} แถว · ยอดไม่ตรง {preview.validation.mismatchedBalances} จุด</span></span>}>
              <div className="mt-3 space-y-3">
                <p>พบแถวรายการ {preview.validation.detectedRows} แถว · อ่านได้ {rows.length} แถว · อ่านไม่ได้ {preview.validation.unreadRows} แถว</p>
                <p>ตรวจยอดคงเหลือรายแถวได้ {preview.validation.checkedBalances} แถว · ยอดไม่ตรง {preview.validation.mismatchedBalances} จุด · ยังแยกเงินเข้า–ออกไม่ได้ {preview.validation.unknownRows} แถว</p>
                <div className="grid gap-3 tabular-nums sm:grid-cols-2">
                  <p>เงินเข้ารวมที่อ่านได้ {formatCurrency(preview.validation.incomeTotal)}</p>
                  <p>เงินออกรวมที่อ่านได้ {formatCurrency(preview.validation.expenseTotal)}</p>
                  <p>ยอดยกมา {preview.validation.openingBalance === null ? "ไม่พบในไฟล์" : formatCurrency(preview.validation.openingBalance)}</p>
                  <p>ยอดยกไปตามไฟล์ {preview.validation.closingBalance === null ? "ไม่พบในไฟล์" : formatCurrency(preview.validation.closingBalance)}</p>
                  <p>ยอดปลายงวดที่คำนวณได้ {preview.validation.expectedClosingBalance === null ? "ยังคำนวณไม่ได้" : formatCurrency(preview.validation.expectedClosingBalance)}</p>
                </div>
                <p className="text-xs text-text-secondary">ผลตรวจครอบคลุมข้อความและรูปแบบตารางที่ตัวอ่านรองรับ ยังต้องตรวจเทียบกับ PDF ต้นฉบับ โดยเฉพาะเมื่อไม่พบยอดยกมาหรือยอดยกไป</p>
              </div>
            </Disclosure></div> : null}
            {rows.length ? <Card className="gap-0 py-0">
              <div className="border-b p-4">
                <SegmentedControl<typeof filter> label="แสดงรายการ" className="mb-3" scrollable disabled={saving || reading} value={filter} onChange={value => { setFilter(value); setFocusRowKey(""); }} options={[
                  ["all", "ทั้งหมด", { count: rows.length }],
                  ["possible", "อาจซ้ำ", { count: rows.filter(row => !row.outcome && possibleDuplicates[row.key]?.length).length }],
                  ["unselected", "ยังไม่เลือก", { count: rows.filter(row => !row.outcome && !row.selected).length }],
                  ["saved", "ดำเนินการแล้ว", { count: saved + duplicates }],
                ]} />
                {selectedPossibleDuplicates ? <Button type="button" variant="outline" className="mb-3" disabled={saving || reading} onClick={skipAllPossibleDuplicates}>ข้ามรายการที่อาจซ้ำทั้งหมด ({selectedPossibleDuplicates})</Button> : null}
                <Checkbox className="min-h-11" label={<>เลือกทั้งหมดที่แยกเงินเข้า–ออกได้ ({eligible.length})</>} disabled={saving || !eligible.length} checked={eligible.length > 0 && eligible.every(r => r.selected) ? true : eligible.some(r => r.selected) ? "indeterminate" : false} onCheckedChange={value => {
                  const checked = value === true;
                  setConfirmed(false); setRows(current => current.map(r => !r.outcome && r.direction !== "unknown" ? { ...r, selected: checked } : r));
                }} />
              </div>
              <ul className="divide-y">{pagination.rows.map(row => (
                <li key={row.key} className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <Checkbox className="min-h-11 min-w-11 pt-1" label={<span className="sr-only">{`เลือกรายการ ${formatDate(row.date)} ${row.description}`}</span>} checked={row.selected} disabled={!canImport || saving || !!row.outcome || row.direction === "unknown"} onCheckedChange={value => selectRow(row.key, value === true)} />
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{row.description}</p><p className="text-xs text-text-secondary">{formatDate(row.date)} · หน้า {row.page} · หมวด {row.category}</p></div>
                    <p className={`shrink-0 text-sm font-bold tabular-nums ${row.direction === "income" ? "text-feedback-success-foreground" : row.direction === "expense" ? "text-feedback-danger-foreground" : "text-text-secondary"}`}><SignedAmount sign={row.direction === "income" ? "+" : row.direction === "expense" ? "-" : "auto"} amount={row.amount} /></p>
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
            <div className="text-sm"><Disclosure summary={`ดูข้อความต้นฉบับที่อ่านได้ (${preview.pages} หน้า)`}><pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-sm">{preview.text}</pre></Disclosure></div>
          </>
        ) : null}
      </div>
      <aside aria-label="สรุปการนำเข้า" className="space-y-4 lg:sticky lg:top-6">
        {preview && rows.length ? <>
              {rows.length ? <Card><CardContent className="space-y-3">
                {!user && ready ? <p className="text-sm text-text-secondary">อ่านตัวอย่างได้โดยไม่เข้าสู่ระบบ หากต้องการบันทึกให้ <Link href="/login?next=/statements" className="text-text-link underline">เข้าสู่ระบบ</Link> แล้วเลือกไฟล์อีกครั้ง</p> : null}
                <p role="status" className="text-sm">บันทึกสำเร็จ {saved} รายการ · ข้ามรายการเดิม {duplicates} รายการ · เลือกไว้ {selected.length} รายการ</p>
                <p className="text-sm tabular-nums">รายรับที่เลือก {formatCurrency(selected.filter(r => r.direction === "income").reduce((s, r) => s + r.amount, 0))} · รายจ่ายที่เลือก {formatCurrency(selected.filter(r => r.direction === "expense").reduce((s, r) => s + r.amount, 0))}</p>
                <Checkbox className="min-h-11" label="ตรวจสอบวันที่ จำนวนเงิน และเงินเข้า–ออกเทียบกับ PDF แล้ว" checked={confirmed} disabled={saving || !selected.length} onCheckedChange={value => setConfirmed(value === true)} />
                <p className="text-xs text-text-secondary">ไฟล์เดิมจะข้ามรายการที่เคยนำเข้าโดยอัตโนมัติ ส่วนรายการจากช่องทางอื่นจะแจ้งเมื่อวันที่ ทิศทางเงิน และยอดตรงกัน การตรวจนี้อาจไม่พบรายการที่ลงวันที่ต่างกัน และไม่รวมรายการที่ยกเลิก หากบันทึกสะดุดสามารถลองรายการที่เหลือต่อได้</p>
                {user && checkedOwner !== user.id ? <div className="space-y-2"><p className="text-sm text-feedback-warning-foreground">ต้องตรวจรายการซ้ำก่อนบันทึก</p><Button variant="outline" disabled={saving || reading} onClick={() => void checkDuplicates()}>ตรวจรายการซ้ำ</Button></div> : null}
                {unresolvedDuplicates ? <div className="space-y-2"><p role="status" className="text-sm text-feedback-warning-foreground">มีรายการที่อาจซ้ำในชุดที่เลือก กรุณาเลือกข้ามหรือเก็บทั้งคู่ที่รายการนั้น</p><Button variant="outline" disabled={saving || reading} onClick={() => showUnresolved(possibleDuplicates)}>ไปยังรายการที่ต้องตรวจ</Button></div> : null}
                <div className="grid gap-2"><Button className="w-full" disabled={!canImport || !user || !accountId || checkedOwner !== user.id || unresolvedDuplicates || !ready || !confirmed || !selected.length || saving || reading || selected.some(r => r.direction === "unknown")} onClick={save}>{saving ? "กำลังตรวจและบันทึก…" : `บันทึก ${selected.length} รายการ`}</Button>{user && !accountId ? <p role="status" className="text-xs text-feedback-warning-foreground">เลือกหรือสร้างบัญชีของ Statement นี้ก่อนจึงจะบันทึกได้</p> : null}</div>
              </CardContent></Card> : null}
              {saved > 0 && !saving ? <Card>
                <CardHeader><CardTitle>ขั้นตอนถัดไป</CardTitle></CardHeader>
                <CardContent className="grid gap-2">
                  <Link href={`/expenses?category=${encodeURIComponent("อื่น ๆ")}${accountId ? `&account=${accountId}` : ""}&month=${savedMonth}`} className={buttonVariants({ variant: "outline", className: "justify-start" })}>จัดหมวดรายการ “อื่น ๆ” ของเดือนนี้</Link>
                  {accounts.length >= 2 ? <Link href="/accounts/transfers-review" className={buttonVariants({ variant: "outline", className: "justify-start" })}>ตรวจรายการโอน{hintCount > 0 ? ` (${hintCount} รายการ)` : ""}</Link> : null}
                  <Link href="/balance-review" className={buttonVariants({ variant: "outline", className: "justify-start" })}>ตรวจยอดเงิน</Link>
                  <Button type="button" variant="outline" className="justify-start" onClick={requestReset}>นำเข้าไฟล์ถัดไป</Button>
                </CardContent>
              </Card> : null}
        </> : (
          <Card>
            <CardHeader><CardTitle>ก่อนเริ่ม</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-4 text-sm">
                <li className="flex gap-3"><LockIcon className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden="true" /><span>ไฟล์และรหัสผ่านใช้เปิด PDF ในเบราว์เซอร์เท่านั้น ระบบส่งเฉพาะรายการที่คุณเลือกบันทึก</span></li>
                <li className="flex gap-3"><InfoIcon className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden="true" /><span>ใช้ PDF Statement จากแอป SCB EASY รหัสเปิดไฟล์คือรหัสที่ธนาคารแจ้ง ไม่ใช่ PIN เข้าแอป</span></li>
                <li className="flex gap-3"><CopyIcon className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden="true" /><span>นำเข้าไฟล์เดิมซ้ำได้ รายการที่เคยบันทึกจะถูกข้าม และรายการที่อาจซ้ำกับช่องทางอื่นจะแจ้งให้ตรวจก่อน</span></li>
              </ul>
              <p className="mt-4 border-t pt-4 text-xs text-text-secondary">ใส่เลข 4 ตัวท้ายให้บัญชีที่ <Link href="/wallet?view=manage" className="text-text-link underline">หน้าบัญชี</Link> แล้วระบบจะเลือกบัญชีให้เองเมื่ออ่านไฟล์ของบัญชีนั้น</p>
            </CardContent>
          </Card>
        )}
      </aside>
      </div>
    </>
  );
}

/** Explains how the account was (or was not) found from what the statement prints. */
function statementAccountHint(last4: string | null, bank: string, matchCount: number): string {
  const suffix = "รายการที่บันทึกจะระบุบัญชีนี้ให้ และนับในยอดคงเหลือของบัญชี";
  if (!last4) return `ไม่พบเลขบัญชีในไฟล์ เลือกบัญชีเองได้ ${suffix}`;
  if (matchCount === 1) return `จับคู่จากเลขบัญชีลงท้าย ${last4} และธนาคาร ${bank} ในไฟล์ ${suffix}`;
  if (matchCount > 1) return `มีหลายบัญชีที่ตรงกับ ${bank} ลงท้าย ${last4} กรุณาเลือกเอง ${suffix}`;
  return `ยังไม่มีบัญชีที่ตรงกับ ${bank} ลงท้าย ${last4} สร้างบัญชีใหม่หรือผูกเลขนี้กับบัญชีเดิมได้ที่นี่ โดยไม่ต้องออกจากหน้านี้`;
}
