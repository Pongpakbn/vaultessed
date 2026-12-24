"use client";

import { CardsIcon, CheckIcon, CopyIcon, InfoIcon, LockIcon, UploadIcon } from "@pongpakbn/icons";
import { Checkbox, Disclosure, FileDropzone, Alert } from "@pongpakbn/ui";
import { SignedAmount } from "@/components/shared/signed-amount";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LockedLink as Link, useLockNavigation } from "@/components/layout/navigation-lock";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { SlideCommit } from "@/components/shared/slide-commit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatementPinDialog } from "./statement-pin-dialog";
import { BlockingProgressDialog } from "./blocking-progress-dialog";
import { StatementAccountDialog } from "./statement-account-dialog";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { useIncomeDay } from "@/hooks/use-income-day";
import { EmptyState } from "@/components/shared/empty-state";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { usePagination } from "@/hooks/use-pagination";
import { useTransferSuggestions } from "@/hooks/use-transfer-suggestions";
import { transferSuggestionCount } from "@/lib/transfer-matching";
import { importStatementRows, type ImportableStatementRow } from "@/lib/data/statement-import";
import { findStatementDuplicates, isCashMatch, isFromSameFile, isPossibleDuplicate, unseenDuplicateKeys, type DuplicateCandidate, type StatementDuplicates } from "@/lib/data/statement-duplicates";
import { formatCurrency, formatDate, formatCategory, formatSourceLabel } from "@/lib/format";
import { storedLabel } from "@/lib/stored-labels";
import { MAX_STATEMENT_BYTES, readStatementPdf, StatementPasswordError } from "@/lib/statements/read-pdf";
import type { StatementPreview } from "@/lib/statements/scb";
import { createFinancialAccount, getFinancialAccounts, updateFinancialAccount } from "@/lib/data/transaction-analysis";
import { accountOptionLabel, accountsMatchingStatement, hasStatementAccount } from "@/lib/account-kinds";
import { addDemoAccount, getDemoAccounts, updateDemoAccount } from "@/lib/demo-accounts";
import type { FinancialAccount } from "@/types/finance";
import { suggestCategory } from "@/lib/statements/suggest-category";
import { newestMonthWithRows } from "@/lib/payday-cycle";
import { plural } from "@/lib/plural";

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
  const [checkedOwner, setCheckedOwner] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "duplicates" | "unselected" | "saved">("all");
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
  // Rows an earlier import of this file saved are left out of the review. A row that only looks like an entry in the
  // records stays, marked and not selected: it may be a real second one, and only the user can tell.
  const isExisting = (key: string) => isFromSameFile(possibleDuplicates[key]);
  const mayBeDuplicate = (row: ReviewRow) => !row.outcome && isPossibleDuplicate(possibleDuplicates[row.key]);
  const matchesCash = (row: ReviewRow) => !row.outcome && isCashMatch(possibleDuplicates[row.key]);
  const newRows = rows.filter(row => row.outcome || !isExisting(row.key));
  const existingCount = rows.length - newRows.length;
  const visibleRows = newRows.filter(row => filter === "all" || (filter === "duplicates" ? mayBeDuplicate(row) : filter === "unselected" ? !row.outcome && !row.selected : !!row.outcome));
  const possibleCount = newRows.filter(mayBeDuplicate).length;
  const cashCount = newRows.filter(matchesCash).length;
  const pagination = usePagination(visibleRows, `${preview?.fingerprint ?? ""}:${filter}:${focusRowKey}`, visibleRows.findIndex(row => row.key === focusRowKey));
  const selected = rows.filter(r => r.selected && !r.outcome && !isExisting(r.key));
  const saved = rows.filter(r => r.outcome === "saved").length;
  // Counted again each time more rows are saved, so the link says how many guesses are waiting.
  const transferHints = useTransferSuggestions();
  const reloadHints = transferHints.reload;
  useEffect(() => { if (saved > 0) reloadHints(); }, [saved, reloadHints]);
  const hintCount = transferHints.status === "ready" ? transferSuggestionCount(transferHints.suggestions) : 0;
  const duplicates = rows.filter(r => r.outcome === "duplicate").length;
  // The payday cycle of the newest saved row, as the ?month= the expense list takes (first day of the month).
  const { incomeDay } = useIncomeDay(!authConfigured);
  const savedMonth = newestMonthWithRows(rows.filter(r => r.outcome === "saved").map(r => r.date), incomeDay);
  const canImport = preview?.validation?.canImport ?? false;
  // Reading or writing: nothing may navigate away. Reviewing rows that are not yet handled: leaving asks first.
  const unsavedRows = !!preview && newRows.some(r => !r.outcome);
  useLockNavigation(reading || saving ? "hard" : unsavedRows ? "confirm" : "none");
  const leave = useConfirmedAction();
  const eligible = canImport ? rows.filter(r => r.direction !== "unknown" && !r.outcome && !isExisting(r.key) && !mayBeDuplicate(r)) : [];
  const eligibleKeys = new Set(eligible.map(r => r.key));
  /** Stores a new check and takes out selected rows whose match the user has not seen yet. Returns how many. */
  function deselectUnseen(latest: StatementDuplicates): number {
    const unseen = new Set(unseenDuplicateKeys(selected.map(row => row.key), possibleDuplicates, latest));
    setPossibleDuplicates(latest);
    setRows(current => current.map(r => unseen.has(r.key) ? { ...r, selected: false } : r));
    return unseen.size;
  }
  async function checkDuplicates() {
    if (!preview || !user || busyRef.current) return;
    busyRef.current = true; setSaving(true); setError(""); setConfirmed(false);
    try {
      deselectUnseen(await findStatementDuplicates(preview.fingerprint, rows, preview.bank));
      setCheckedOwner(user.id);
    } catch { setCheckedOwner(null); setError("Could not check for duplicates. Please check again before saving"); }
    finally { busyRef.current = false; setSaving(false); }
  }

  function selectRow(key: string, selected: boolean) {
    setConfirmed(false);
    setRows(current => current.map(r => r.key === key && !r.outcome && r.direction !== "unknown" ? { ...r, selected } : r));
  }


  function resetAll() {
    setFile(null); setUnlockError(""); setUnlockOpen(false); setFailureCount(0);
    setPreview(null); setRows([]); setError(""); setProgress(""); setConfirmed(false);
    setPossibleDuplicates({}); setCheckedOwner(null);
    setPickedAccountId(null); setChangingAccount(false); setSaveProgress(null);
  }
  /** Throwing away rows that were read but not saved asks first. */
  function requestReset() {
    if (!unsavedRows) { resetAll(); return; }
    leave.request({ title: "Read another file?", description: "Entries you have not saved will be lost, and you will need to choose the file and enter its password again", confirmLabel: "Read another file", destructive: true, action: resetAll });
  }

  async function runRead(submittedPassword: string, target: File | null = file) {
    if (!target || busyRef.current) return;
    if (target.size > MAX_STATEMENT_BYTES) { setUnlockOpen(false); setError("The file is larger than 20 MB"); return; }
    busyRef.current = true;
    setReading(true); setError(""); setUnlockError(""); setPreview(null); setRows([]); setConfirmed(false);
    setPossibleDuplicates({}); setCheckedOwner(null);
    setFilter("all"); setFocusRowKey(""); setPickedAccountId(null); setChangingAccount(false);
    setProgress("Opening PDF…");
    const abort = new AbortController();
    controller.current = abort;
    try {
      const result = await readStatementPdf(target, submittedPassword, abort.signal, (n, total) => setProgress(`Reading page ${n}/${total}`));
      if (abort.signal.aborted) return;
      setUnlockOpen(false);
      setPreview(result);
      // Rows with a known direction start selected when the statement's own totals check out; possible duplicates are
      // taken back out below, once they are known.
      const clean = result.validation?.status === "matched" && result.validation.canImport;
      setRows(result.rows.map(r => ({ ...r, selected: clean && r.direction !== "unknown", category: suggestCategory(r) })));
      setProgress(`Read ${plural(result.pages, "page")} and found ${plural(result.rows.length, "entry", "entries")}`);
      if (user) {
        try {
          const found = await findStatementDuplicates(result.fingerprint, result.rows.map(row => ({ ...row, category: suggestCategory(row) })), result.bank);
          setPossibleDuplicates(found);
          setRows(current => current.map(r => isFromSameFile(found[r.key]) || isPossibleDuplicate(found[r.key]) ? { ...r, selected: false } : r));
          setCheckedOwner(user.id);
        } catch { setError("The file was read, but duplicates could not be checked. Please check again before saving"); }
      }
      requestAnimationFrame(() => reviewRef.current?.focus());
    } catch (cause) {
      if (abort.signal.aborted) { setUnlockOpen(false); setProgress("Reading stopped"); return; }
      setProgress("");
      if (cause instanceof StatementPasswordError) {
        // The file asked for a password: ask for it. A rejected attempt keeps the dialog open to retry right away.
        setUnlockError(submittedPassword ? cause.message : ""); setFailureCount(n => n + 1); setUnlockOpen(true);
      } else {
        setUnlockOpen(false);
        setError(cause instanceof Error && !/PDF|Worker|fetch|Font/i.test(cause.message) ? cause.message : "Could not read the PDF. It may be damaged or not supported. Check the file and try again");
      }
    } finally {
      busyRef.current = false; setReading(false); controller.current = null;
    }
  }

  async function save() {
    if (!preview || !canImport || !user || !accountId || checkedOwner !== user.id || !confirmed || busyRef.current || selected.length === 0) return;
    busyRef.current = true; setSaving(true); setError(""); setSaveProgress(null);
    try {
      // Refresh before writing: another channel may have recorded a transaction since preview.
      const latest = await findStatementDuplicates(preview.fingerprint, rows, preview.bank);
      if (deselectUnseen(latest)) {
        setConfirmed(false);
        setError("Some entries now match ones just saved from somewhere else, so they are no longer selected. Please review again, then save");
        return;
      }
      await importStatementRows(preview.fingerprint, selected, (key, outcome) => {
        setRows(current => current.map(r => r.key === key ? { ...r, outcome, selected: false } : r));
      }, accountId, preview.bank ?? "SCB", (done, total) => setSaveProgress({ done, total }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save. Please try again"); }
    finally { busyRef.current = false; setSaving(false); setConfirmed(false); setSaveProgress(null); }
  }

  async function createStatementAccount(name: string): Promise<string> {
    const details = { name, kind: "bank" as const, institution: bankLabel, numberLast4: preview?.accountLast4 ?? null };
    if (user) await createFinancialAccount(details); else addDemoAccount(details);
    const made = (await loadAccounts()).find(a => a.name === name);
    if (!made) throw new Error("The account was created but could not be found. Please choose it from the account list");
    return made.id;
  }
  async function attachStatementNumber(id: string): Promise<string> {
    const account = accounts.find(a => a.id === id);
    if (!account) throw new Error("This account was not found. Please choose again");
    const details = { name: account.name, kind: account.kind ?? "bank", institution: account.institution ?? bankLabel, numberLast4: preview?.accountLast4 ?? account.numberLast4 ?? null, statementDay: account.statementDay ?? null, dueDay: account.dueDay ?? null };
    if (user) await updateFinancialAccount(id, details); else updateDemoAccount(id, details);
    await loadAccounts();
    return id;
  }
  // No account fits the file: offer to create or link one right away (until the user closes it for this file).
  const promptForAccount = !!preview && !!user && !!loadedAccounts && !reading && matches.length === 0 && !pickedAccountId && dismissedPrompt !== preview.fingerprint;

  return (
    <>
      <PageHeader title="Transactions" tabs={<SectionNavigation />} description="Reads the entries in an SCB EASY PDF, then saves only the ones you choose" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0 space-y-6">
        {needsBankAccount ? (
          <Card>
            <CardContent>
              <EmptyState title="You need a bank account before importing" description="Add a bank account on the accounts page, then come back to choose your statement" action={<Link href="/wallet?view=manage" className={buttonVariants({})}>Add account</Link>} />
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
                  <p className="text-xs text-text-secondary">Read {plural(preview.pages, "page")} · found {plural(rows.length, "entry", "entries")}</p>
                </div>
              </div>
              <Button type="button" variant="outline" disabled={saving} onClick={requestReset}>Read another file</Button>
            </CardContent>
          </Card>
        ) : (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><LockIcon className="size-5" aria-hidden="true" /> Open statement</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="statement-file">PDF from SCB EASY</Label>
                <FileDropzone id="statement-file" accept=".pdf,application/pdf" file={file} hint="PDF up to 20 MB / 100 pages" disabled={checkingAccounts || reading || saving} onFileChange={picked => {
                  setFile(picked); setUnlockError("");
                  setPreview(null); setRows([]); setError(""); setProgress(""); setConfirmed(false);
                  setPossibleDuplicates({}); setCheckedOwner(null);
                  // Try it without a password first; the password dialog opens only if the file asks for one.
                  if (picked) void runRead("", picked);
                }} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant={preview ? "outline" : "default"} disabled={!file || reading || saving} onClick={() => void runRead("")}><UploadIcon className="size-4" aria-hidden="true" />{reading ? "Reading…" : "Read statement"}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
        )}
        <StatementPinDialog open={unlockOpen && !!file} fileName={file?.name ?? ""} reading={reading} progress={progress} error={unlockError} failureCount={failureCount}
          onOpenChange={setUnlockOpen} onSubmit={pw => void runRead(pw)} />
        {/* Reading without the password dialog (most files) and saving block the page with their own progress. */}
        <BlockingProgressDialog open={reading && !unlockOpen} title="Reading statement" message={progress || "Opening PDF…"} onCancel={() => controller.current?.abort()} />
        <BlockingProgressDialog open={saving} title="Saving statement" message={saveProgress ? `Saving ${saveProgress.done} of ${plural(saveProgress.total, "entry", "entries")}` : "Checking for duplicates before saving…"} value={saveProgress ? Math.round(saveProgress.done / saveProgress.total * 100) : null} />
        {leave.confirmation}
        {(accountDialogOpen || promptForAccount) && preview ? <StatementAccountDialog bank={bankLabel} last4={preview.accountLast4} canCreate={matches.length === 0}
          candidates={accounts.filter(a => ((a.kind ?? "bank") === "bank" || a.kind === "credit_card") && (!preview.accountLast4 || !a.numberLast4))}
          onClose={() => { setAccountDialogOpen(false); setDismissedPrompt(preview.fingerprint); }} onCreate={createStatementAccount} onAttach={attachStatementNumber}
          onResolved={id => { setPickedAccountId(id); setChangingAccount(false); }} /> : null}
        {/* Stays in the DOM so the result is announced; visually the compact file card shows it once read. */}
        <p role="status" className={preview && !reading ? "sr-only" : "text-sm text-text-secondary"}>{progress}</p>
        {error ? <Alert id="statement-error" role="alert" tone="danger" title={error} /> : null}
        {preview ? (
          <>
            <div className="space-y-3">
              {/* wds-allow: focused only by script after reading, never reachable by Tab, so it needs no ring */}
              <h2 ref={reviewRef} tabIndex={-1} className="text-heading-sm outline-none">Review entries{newRows.length ? ` (${newRows.length})` : ""}</h2>
              <p className="text-sm text-text-secondary">Entries are shown as they appear on the statement and cannot be edited. Choose only the ones you want to import. Transfers between your accounts may not be income or spending</p>
              {preview.warnings.map(w => <p key={w} className="rounded-container-sm bg-feedback-warning-background p-3 text-sm text-feedback-warning-foreground">{w}</p>)}
            </div>
            {user ? <Card><CardContent className="space-y-3">
              {chosenAccount && !changingAccount ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <CheckIcon className="size-4 shrink-0 text-feedback-success-foreground" aria-hidden="true" />
                    <p className="min-w-0 text-sm font-medium"><span className="break-words">{accountOptionLabel(chosenAccount)}</span> <span className="font-normal text-text-secondary">— {!pickedAccountId && autoAccount ? "Matched automatically" : "Chosen by you"}</span></p>
                  </div>
                  <Button type="button" variant="outline" size="sm" disabled={saving || reading} onClick={() => setChangingAccount(true)}>Change</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="statement-account">This statement is for</Label>
                    <FieldSelect id="statement-account" className="w-full sm:max-w-sm" disabled={saving || reading} value={accountId} onValueChange={id => { setPickedAccountId(id); setChangingAccount(false); }} placeholder="Choose account" options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={saving || reading} onClick={() => setAccountDialogOpen(true)}><CardsIcon className="size-4" aria-hidden="true" />Create or link account</Button>
                    {changingAccount && chosenAccount ? <Button type="button" variant="ghost" size="sm" onClick={() => setChangingAccount(false)}>Cancel</Button> : null}
                  </div>
                  {!accountId ? <p role="status" className="text-sm text-feedback-warning-foreground">Choose an account before saving</p> : null}
                </div>
              )}
              <p className="text-xs text-text-secondary">{statementAccountHint(preview.accountLast4, bankLabel, matches.length)}</p>
            </CardContent></Card> : null}
            {preview.validation ? <div className="text-sm"><Disclosure summary={<span className="flex flex-wrap items-center justify-between gap-2"><span className="flex flex-wrap items-center gap-2 font-medium">Check results <StatusBadge tone={preview.validation.status === "matched" ? "success" : preview.validation.status === "mismatch" ? "danger" : "warning"}>{preview.validation.status === "matched" ? "All checked balances match" : preview.validation.status === "mismatch" ? "Some data does not match" : "Balances could not be fully checked"}</StatusBadge></span>
                <span className="text-xs tabular-nums text-text-secondary">Read {rows.length}/{preview.validation.detectedRows} rows · balance mismatches {preview.validation.mismatchedBalances} </span></span>}>
              <div className="mt-3 space-y-3">
                <p>Found {preview.validation.detectedRows} rows · read {rows.length} rows · could not read {preview.validation.unreadRows} rows</p>
                <p>Running balances checked: {preview.validation.checkedBalances} rows · balance mismatches {preview.validation.mismatchedBalances} · direction unclear {preview.validation.unknownRows} rows</p>
                <div className="grid gap-3 tabular-nums sm:grid-cols-2">
                  <p>Total money in {formatCurrency(preview.validation.incomeTotal)}</p>
                  <p>Total money out {formatCurrency(preview.validation.expenseTotal)}</p>
                  <p>Balance brought forward {preview.validation.openingBalance === null ? "Not found in the file" : formatCurrency(preview.validation.openingBalance)}</p>
                  <p>Balance carried forward in the file {preview.validation.closingBalance === null ? "Not found in the file" : formatCurrency(preview.validation.closingBalance)}</p>
                  <p>Calculated closing balance {preview.validation.expectedClosingBalance === null ? "Cannot be calculated yet" : formatCurrency(preview.validation.expectedClosingBalance)}</p>
                </div>
                <p className="text-xs text-text-secondary">This covers the text and table formats the reader supports. Still compare it with the original PDF, especially if the balance brought or carried forward was not found</p>
              </div>
            </Disclosure></div> : null}
            {existingCount > 0 && newRows.length === 0 ? <EmptyState variant="cleared" title="Nothing new in this file" description={`All ${plural(existingCount, "entry", "entries")} were already imported from this file, so there is nothing to import`} /> : null}
            {existingCount > 0 && newRows.length > 0 ? <p role="status" className="text-sm text-text-secondary">{`${plural(existingCount, "entry", "entries")} already imported from this file and skipped. ${plural(newRows.length, "entry", "entries")} left`}</p> : null}
            {possibleCount > 0 ? <Alert tone="warning" title={`${plural(possibleCount, "entry", "entries")} may be ${possibleCount === 1 ? "a duplicate" : "duplicates"}`}>The date and amount match something you already saved. Select one only if it is a separate entry and you want to keep both</Alert> : null}
            {cashCount > 0 ? <Alert tone="info" title={`${plural(cashCount, "entry", "entries")} ${cashCount === 1 ? "matches" : "match"} spending or income you recorded as cash`}>The date and amount are the same. If it is the same money, saving counts it twice. Clear the entry here, or delete the cash one</Alert> : null}
            {newRows.length ? <Card className="gap-0 py-0">
              <div className="border-b p-4">
                <SegmentedControl<typeof filter> label="Show entries" className="mb-3" scrollable disabled={saving || reading} value={filter} onChange={value => { setFilter(value); setFocusRowKey(""); }} options={[
                  ["all", "All", { count: newRows.filter(row => !row.outcome).length }],
                  ["duplicates", "May be duplicates", { count: possibleCount }],
                  ["unselected", "Not selected", { count: newRows.filter(row => !row.outcome && !row.selected).length }],
                  ["saved", "Done", { count: saved + duplicates }],
                ]} />
                <Checkbox className="min-h-11" label={<>Select all new entries with a clear direction ({eligible.length})</>} disabled={saving || !eligible.length} checked={eligible.length > 0 && eligible.every(r => r.selected) ? true : eligible.some(r => r.selected) ? "indeterminate" : false} onCheckedChange={value => {
                  const checked = value === true;
                  setConfirmed(false); setRows(current => current.map(r => eligibleKeys.has(r.key) ? { ...r, selected: checked } : r));
                }} />
              </div>
              <ul className="divide-y">{pagination.rows.map(row => (
                <li key={row.key} className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <Checkbox className="min-h-11 min-w-11" label={<span className="sr-only">{`Select ${formatDate(row.date)} ${row.description}`}</span>} checked={row.selected} disabled={!canImport || saving || !!row.outcome || row.direction === "unknown"} onCheckedChange={value => selectRow(row.key, value === true)} />
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{row.description}</p><p className="text-xs text-text-secondary">{formatDate(row.date)} · page {row.page} · category {formatCategory(row.category)}</p></div>
                    <p className={`shrink-0 text-sm font-bold tabular-nums ${row.direction === "income" ? "text-feedback-success-foreground" : row.direction === "expense" ? "text-feedback-danger-foreground" : "text-text-secondary"}`}><SignedAmount sign={row.direction === "income" ? "+" : row.direction === "expense" ? "-" : "auto"} amount={row.amount} /></p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={row.direction === "income" ? "success" : row.direction === "expense" ? "danger" : "warning"}>{row.direction === "income" ? "Money in" : row.direction === "expense" ? "Money out" : "Direction unclear"}</StatusBadge>
                    {row.balance !== null ? <p className="text-xs text-text-secondary tabular-nums">Current balance {formatCurrency(row.balance)}</p> : null}
                  </div>
                  {mayBeDuplicate(row) ? <div className="space-y-1 rounded-container-sm bg-feedback-warning-background p-3 text-sm text-feedback-warning-foreground">
                    <p className="font-medium">{row.selected ? "Keeping both" : "May be a duplicate"}</p>
                    {possibleDuplicates[row.key].map(match => <SavedMatch key={match.id} match={match} />)}
                  </div> : null}
                  {matchesCash(row) ? <div className="space-y-1 rounded-container-sm bg-feedback-info-background p-3 text-sm text-feedback-info-foreground">
                    <p className="font-medium">A cash entry has the same date and amount</p>
                    {possibleDuplicates[row.key].map(match => <SavedMatch key={match.id} match={match} />)}
                  </div> : null}
                  {row.outcome ? <p className="text-sm text-feedback-success-foreground">{row.outcome === "saved" ? "Saved" : "Skipped, already imported from this file"}</p> : null}
                </li>
              ))}</ul>
              {visibleRows.length === 0 ? <EmptyState size="sm" variant="no-results" title="No entries in this filter" description="Try showing different entries" /> : null}
              <TablePagination pagination={pagination} />
            </Card> : null}
          </>
        ) : null}
      </div>
      <aside aria-label="Import summary" className="space-y-4 lg:sticky lg:top-6">
        {preview && newRows.length ? <>
              {newRows.length ? <Card><CardContent className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login is a route handler that redirects off-site */}
                {!user && ready ? <p className="text-sm text-text-secondary">You can read a sample without signing in. To save, <a href="/auth/login?next=/statements" className="text-text-link underline">sign in</a> and choose the file again</p> : null}
                <p role="status" className="text-sm">Saved {plural(saved, "entry", "entries")} · skipped {duplicates} existing · {selected.length} selected</p>
                <p className="text-sm tabular-nums">Income selected {formatCurrency(selected.filter(r => r.direction === "income").reduce((s, r) => s + r.amount, 0))} · expenses selected {formatCurrency(selected.filter(r => r.direction === "expense").reduce((s, r) => s + r.amount, 0))}</p>
                <Checkbox className="min-h-11" label="I checked the dates, amounts and directions against the PDF" checked={confirmed} disabled={saving || !selected.length} onCheckedChange={value => setConfirmed(value === true)} />
                <p className="text-xs text-text-secondary">Entries already imported from this file are skipped. Others that match a saved entry (same date, direction, amount and time) are marked as possible duplicates and left for you to decide. Entries that only match one recorded as cash stay selected, with a note. This check may miss entries recorded on a different date than the statement</p>
                {user && checkedOwner !== user.id ? <div className="space-y-2"><p className="text-sm text-feedback-warning-foreground">Check for duplicates before saving</p><Button variant="outline" disabled={saving || reading} onClick={() => void checkDuplicates()}>Check duplicates</Button></div> : null}
                <div className="grid gap-2"><SlideCommit disabled={!canImport || !user || !accountId || checkedOwner !== user.id || !ready || !confirmed || !selected.length || saving || reading || selected.some(r => r.direction === "unknown")} busy={saving} label={`Slide to save ${plural(selected.length, "entry", "entries")}`} busyLabel="Checking and saving…" onCommit={save} />{user && !accountId ? <p role="status" className="text-xs text-feedback-warning-foreground">Choose or create the account for this statement before saving</p> : null}</div>
              </CardContent></Card> : null}
              {saved > 0 && !saving ? <Card>
                <CardHeader><CardTitle>Next steps</CardTitle></CardHeader>
                <CardContent className="grid gap-2">
                  <Link href={`/expenses?category=${encodeURIComponent("อื่น ๆ")}${accountId ? `&account=${accountId}` : ""}&month=${savedMonth}`} className={buttonVariants({ variant: "outline", className: "justify-start" })}>Categorize this month’s “Other” entries</Link>
                  {accounts.length >= 2 ? <Link href="/accounts/transfers-review" className={buttonVariants({ variant: "outline", className: "justify-start" })}>Check transfers{hintCount > 0 ? ` (${plural(hintCount, "entry", "entries")})` : ""}</Link> : null}
                  <Link href="/balance-review" className={buttonVariants({ variant: "outline", className: "justify-start" })}>Check balance</Link>
                  <Button type="button" variant="outline" className="justify-start" onClick={requestReset}>Import another file</Button>
                </CardContent>
              </Card> : null}
        </> : (
          <Card>
            <CardHeader><CardTitle>Before you start</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-4 text-sm">
                <li className="flex gap-3"><LockIcon className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden="true" /><span>The file and password are only used to open the PDF in your browser. Only the entries you choose to save are sent</span></li>
                <li className="flex gap-3"><InfoIcon className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden="true" /><span>Use a statement PDF from the SCB EASY app. The file password is the one the bank gives you, not your app PIN</span></li>
                <li className="flex gap-3"><CopyIcon className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden="true" /><span>You can import the same file again. Entries already saved are skipped, and possible duplicates from elsewhere are flagged for you to check</span></li>
              </ul>
              <p className="mt-4 border-t pt-4 text-xs text-text-secondary">Add the last 4 digits to an account on the <Link href="/wallet?view=manage" className="text-text-link underline">accounts page</Link> and it will be picked automatically when you read its statement</p>
            </CardContent>
          </Card>
        )}
      </aside>
      </div>
    </>
  );
}

/** The entry in the records that a statement row matches. */
function SavedMatch({ match }: { match: DuplicateCandidate }) {
  return <>
    <p className="break-words">Already saved: {storedLabel(match.description)} · {formatDate(match.date)} · {formatCurrency(match.amount)} · {formatSourceLabel(match.source)}</p>
    {match.pending ? <p>That entry is still waiting for your review</p> : null}
  </>;
}

/** Explains how the account was (or was not) found from what the statement prints. */
function statementAccountHint(last4: string | null, bank: string, matchCount: number): string {
  const suffix = "Saved entries are tagged to this account and count in its balance";
  if (!last4) return `No account number was found in the file, so you can choose the account yourself. ${suffix}`;
  if (matchCount === 1) return `Matched by the account ending ${last4} and the bank ${bank} in the file. ${suffix}`;
  if (matchCount > 1) return `Several accounts match ${bank} ending ${last4}. Please choose one. ${suffix}`;
  return `No account matches ${bank} ending ${last4} yet. Create one or link this number to an existing account here, without leaving this page`;
}
