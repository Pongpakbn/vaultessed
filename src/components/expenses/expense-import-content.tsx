"use client";

// /expenses/import: choose a CSV → map its columns → review every row
// (money out as expenses, money in as incomes) → import the chosen ones
// as one batch, undoable from the list below. The file is read and
// parsed in the browser; only the chosen rows are sent, through
// import_transactions (migration 027).

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileUp, Undo2 } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { ActionErrorAlert, SuccessBanner, useAutoHideMessage } from "@/components/shared/list-page";
import { SignedAmount } from "@/components/shared/signed-amount";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { expensesErrorMessage } from "@/hooks/use-expenses-source";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { parseCsv, type CsvTable } from "@/lib/csv";
import { todayInBangkok } from "@/lib/dates";
import {
  candidateDateRange,
  choiceOf,
  classifyRows,
  extractRows,
  guessMapping,
  isCategory,
  isIncludable,
  isIncomeType,
  MAX_IMPORT_ROWS,
  summarize,
  withChoice,
  type AmountMapping,
  type ColumnMapping,
  type ExistingTransaction,
  type ImportRow,
  type IncludableRow,
  type RowChoice,
  type SignConvention,
} from "@/lib/data/expense-import-core";
import {
  getTransactionsForDuplicateCheck,
  importTransactions,
  listImportBatches,
  undoImportBatch,
  type ImportBatch,
  type ImportResult,
} from "@/lib/data/expense-import";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate, formatSourceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PREVIEW_PAGE = 100;

const NO_EXISTING: ExistingTransaction[] = [];

/** Everything derived from one chosen file. Changing the mapping or the
 *  sign starts the per-row choices over, since the rows change. */
type Draft = {
  fileName: string;
  table: CsvTable;
  mapping: ColumnMapping;
  sign: SignConvention;
  choices: Map<number, RowChoice>;
};

type ExistingState =
  | { key: string; status: "ready"; rows: ExistingTransaction[] }
  | { key: string; status: "error"; message: string };

function resultMessage(result: ImportResult): string {
  const inserted = result.expensesInserted + result.incomesInserted;
  if (inserted === 0) return "ไม่มีรายการใหม่ ทุกรายการเคยนำเข้าแล้ว";
  const skipped = result.skipped > 0 ? ` · ข้าม ${result.skipped} รายการที่เคยนำเข้าแล้ว` : "";
  return `นำเข้าแล้ว รายจ่าย ${result.expensesInserted} · รายรับ ${result.incomesInserted} รายการ${skipped}`;
}

/** Thai bank exports are often Windows-874 (TIS-620), not UTF-8. */
function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-874").decode(bytes);
  }
}

export function ExpenseImportContent() {
  const [today] = useState(() => todayInBangkok());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useAutoHideMessage(4000);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [visible, setVisible] = useState(PREVIEW_PAGE);

  // ---------- Rows ----------

  const extracted = useMemo(
    () => (draft ? extractRows(draft.table, draft.mapping, draft.sign, today) : []),
    [draft, today]
  );
  const range = candidateDateRange(extracted);
  const rangeFrom = range?.from;
  const rangeTo = range?.to;
  const rangeKey = range ? `${range.from}|${range.to}` : "";

  const [existing, setExisting] = useState<ExistingState | null>(null);
  const [existingReload, setExistingReload] = useState(0);
  useEffect(() => {
    if (!rangeFrom || !rangeTo) return;
    let cancelled = false;
    const key = `${rangeFrom}|${rangeTo}`;
    getTransactionsForDuplicateCheck({ from: rangeFrom, to: rangeTo })
      .then((rows) => {
        if (!cancelled) setExisting({ key, status: "ready", rows });
      })
      .catch((error) => {
        if (!cancelled) setExisting({ key, status: "error", message: expensesErrorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [rangeFrom, rangeTo, existingReload]);

  // A file with no importable rows needs no lookup; otherwise only a
  // result for the current date range counts (older ones are stale).
  const loaded = range && existing?.key === rangeKey ? existing : null;
  const existingForRange = !range ? NO_EXISTING : loaded?.status === "ready" ? loaded.rows : null;
  const existingError = loaded?.status === "error" ? loaded.message : null;

  const rows: ImportRow[] | null = useMemo(() => {
    if (!draft || !existingForRange) return null;
    return classifyRows(extracted, existingForRange).map((row) =>
      withChoice(row, draft.choices.get(row.line))
    );
  }, [draft, extracted, existingForRange]);

  const summary = rows ? summarize(rows) : null;
  const includedTotal = summary ? summary.included.expense + summary.included.income : 0;

  // ---------- Batches ----------

  const [batches, setBatches] = useState<ImportBatch[] | null>(null);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchesReload, setBatchesReload] = useState(0);
  const [undoing, setUndoing] = useState<ImportBatch | null>(null);
  useEffect(() => {
    let cancelled = false;
    listImportBatches()
      .then((list) => {
        if (cancelled) return;
        setBatches(list);
        setBatchesError(null);
      })
      .catch((error) => {
        if (!cancelled) setBatchesError(expensesErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [batchesReload]);

  // ---------- Actions ----------

  async function chooseFile(file: File | undefined) {
    setFileError(null);
    setActionError(null);
    setResult(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileError("ไฟล์ใหญ่เกิน 5 MB");
      setDraft(null);
      return;
    }
    const table = parseCsv(decodeCsv(await file.arrayBuffer()));
    if (table.headers.length === 0 || table.rows.length === 0) {
      setFileError("ไม่พบข้อมูลในไฟล์ (ต้องมีแถวหัวตารางและอย่างน้อย 1 รายการ)");
      setDraft(null);
      return;
    }
    setVisible(PREVIEW_PAGE);
    // Always re-check: the same dates may have gained records since
    // (an import a moment ago included).
    setExisting(null);
    setExistingReload((n) => n + 1);
    setDraft({
      fileName: file.name,
      table,
      mapping: guessMapping(table.headers),
      sign: "negative_is_expense",
      choices: new Map(),
    });
  }

  function updateMapping(mapping: ColumnMapping) {
    setDraft((prev) => prev && { ...prev, mapping, choices: new Map() });
  }

  function updateSign(sign: SignConvention) {
    setDraft((prev) => prev && { ...prev, sign, choices: new Map() });
  }

  function updateChoice(row: IncludableRow, choice: RowChoice) {
    setDraft((prev) => prev && { ...prev, choices: new Map(prev.choices).set(row.line, choice) });
  }

  async function runImport() {
    if (!draft || !rows) return;
    const chosen = rows.filter(isIncludable).filter((row) => row.include);
    setActionError(null);
    setImporting(true);
    try {
      const outcome = await importTransactions(draft.fileName, chosen);
      setResult(outcome);
      setDraft(null);
      setBatchesReload((n) => n + 1);
    } catch (error) {
      setActionError(expensesErrorMessage(error));
    } finally {
      setImporting(false);
    }
  }

  async function confirmUndo() {
    if (!undoing) return;
    setActionError(null);
    try {
      await undoImportBatch(undoing.id);
      if (result?.batchId === undoing.id) setResult(null);
      setUndoing(null);
      setBatchesReload((n) => n + 1);
      setSuccessMessage(`ยกเลิกการนำเข้า "${undoing.fileName}" แล้ว`);
    } catch (error) {
      setActionError(expensesErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  const resultBatch = result?.batchId ? batches?.find((b) => b.id === result.batchId) : undefined;

  return (
    <>
      <PageHeader
        title="นำเข้ารายจ่ายและรายรับจาก CSV"
        description="รายการเดินบัญชีธนาคารหรือไฟล์ที่ส่งออกจากแอปอื่น · ยอดถอนเป็นรายจ่าย ยอดฝากเป็นรายรับ"
        action={
          <Link href="/expenses" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft className="size-4" />
            กลับไปหน้ารายจ่าย
          </Link>
        }
      />

      {actionError ? (
        <ActionErrorAlert message={actionError} onDismiss={() => setActionError(null)} />
      ) : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}

      {result ? (
        <Card className="mb-4 border-success/40 bg-success/10">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-success-strong" role="status">
              {resultMessage(result)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/expenses" className={buttonVariants({ variant: "outline" })}>
                ดูรายจ่าย
              </Link>
              <Link href="/incomes" className={buttonVariants({ variant: "outline" })}>
                ดูรายรับ
              </Link>
              {resultBatch ? (
                <Button variant="outline" onClick={() => setUndoing(resultBatch)}>
                  <Undo2 className="size-4" />
                  ยกเลิกการนำเข้า
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>1. เลือกไฟล์ CSV</CardTitle>
          <CardDescription>
            ไฟล์ถูกอ่านในเบราว์เซอร์นี้เท่านั้น ไม่ถูกอัปโหลดขึ้นเซิร์ฟเวอร์ · แถวแรกต้องเป็นหัวตาราง
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="csv-file" className="sr-only">
            ไฟล์ CSV
          </Label>
          <Input
            id="csv-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = ""; // choosing the same file again still fires
              void chooseFile(file);
            }}
          />
          {draft ? (
            <p className="text-sm text-muted-foreground">
              {draft.fileName} · {draft.table.rows.length} แถว
            </p>
          ) : null}
          {fileError ? (
            <p className="text-sm text-destructive" role="alert">
              {fileError}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {draft ? (
        <>
          <MappingCard
            headers={draft.table.headers}
            mapping={draft.mapping}
            sign={draft.sign}
            onMappingChange={updateMapping}
            onSignChange={updateSign}
          />

          <Card className="mb-4">
            <CardHeader>
              <CardTitle>3. ตรวจสอบรายการ</CardTitle>
              <CardDescription>
                รายการที่ยอดและวันที่ (±1 วัน) ตรงกับรายจ่ายหรือรายรับที่บันทึกไว้แล้วจะไม่ถูกเลือกไว้ก่อน
                ติ๊กเลือกได้ถ้าเป็นคนละรายการ
              </CardDescription>
            </CardHeader>
            <CardContent>
              {existingError ? (
                <div className="flex flex-wrap items-center gap-2 text-sm text-destructive" role="alert">
                  <span>ตรวจรายการซ้ำไม่สำเร็จ: {existingError}</span>
                  <Button variant="outline" size="sm" onClick={() => {
                      setExisting(null);
                      setExistingReload((n) => n + 1);
                    }}
                  >
                    ลองใหม่
                  </Button>
                </div>
              ) : !rows || !summary ? (
                <p className="text-sm text-muted-foreground">กำลังตรวจรายการซ้ำ…</p>
              ) : (
                <>
                  <p className="mb-3 text-sm" aria-live="polite">
                    จะนำเข้า รายจ่าย{" "}
                    <span className="font-semibold">{summary.included.expense}</span> · รายรับ{" "}
                    <span className="font-semibold">{summary.included.income}</span> · ซ้ำ{" "}
                    {summary.duplicates} · ข้าม {summary.skipped}
                  </p>
                  <PreviewRows rows={rows.slice(0, visible)} onChoiceChange={updateChoice} />
                  {rows.length > visible ? (
                    <div className="mt-3 flex justify-center">
                      <Button variant="outline" onClick={() => setVisible((n) => n + PREVIEW_PAGE)}>
                        แสดงเพิ่ม ({rows.length - visible} รายการ)
                      </Button>
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                    {includedTotal > MAX_IMPORT_ROWS ? (
                      <p className="text-sm text-destructive">
                        นำเข้าได้ครั้งละไม่เกิน {MAX_IMPORT_ROWS} รายการ
                      </p>
                    ) : null}
                    <Button
                      onClick={runImport}
                      disabled={importing || includedTotal === 0 || includedTotal > MAX_IMPORT_ROWS}
                    >
                      <FileUp className="size-4" />
                      {importing ? "กำลังนำเข้า…" : `นำเข้า ${includedTotal} รายการ`}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>การนำเข้าล่าสุด</CardTitle>
          <CardDescription>ยกเลิกการนำเข้าจะลบรายจ่ายและรายรับทุกรายการที่มาจากไฟล์นั้น</CardDescription>
        </CardHeader>
        <CardContent>
          {batchesError ? (
            <p className="text-sm text-destructive" role="alert">
              {batchesError}
            </p>
          ) : !batches ? (
            <p className="text-sm text-muted-foreground">กำลังโหลด…</p>
          ) : batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">ยังไม่เคยนำเข้า</p>
          ) : (
            <ul className="divide-y">
              {batches.map((batch) => (
                <li key={batch.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{batch.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(toBangkokISODate(new Date(batch.createdAt)))} · {batch.rowCount} รายการ
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setUndoing(batch)}>
                    ยกเลิกการนำเข้า
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDeleteDialog
        open={undoing !== null}
        onOpenChange={(next) => {
          if (!next) setUndoing(null);
        }}
        title="ยกเลิกการนำเข้า"
        description={
          undoing
            ? `ลบรายจ่ายและรายรับ ${undoing.rowCount} รายการที่นำเข้าจาก "${undoing.fileName}" หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        confirmLabel="ยกเลิกการนำเข้า"
        busyLabel="กำลังลบ…"
        onConfirm={confirmUndo}
      />
    </>
  );
}

// ---------- Mapping ----------

const NONE = "none";

function MappingCard({
  headers,
  mapping,
  sign,
  onMappingChange,
  onSignChange,
}: {
  headers: string[];
  mapping: ColumnMapping;
  sign: SignConvention;
  onMappingChange: (mapping: ColumnMapping) => void;
  onSignChange: (sign: SignConvention) => void;
}) {
  const columns = headers.map((header, index) => ({
    value: String(index),
    label: header.trim() || `คอลัมน์ ${index + 1}`,
  }));
  const amount = mapping.amount;

  function setAmount(next: AmountMapping) {
    onMappingChange({ ...mapping, amount: next });
  }

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>2. จับคู่คอลัมน์</CardTitle>
        <CardDescription>เดาจากหัวตารางให้แล้ว ตรวจและแก้ได้</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ColumnSelect
          id="map-date"
          label="วันที่"
          options={columns}
          value={String(mapping.date)}
          onChange={(v) => onMappingChange({ ...mapping, date: Number(v) })}
        />
        <ColumnSelect
          id="map-description"
          label="รายละเอียด / ร้านค้า"
          options={[{ value: NONE, label: "ไม่มี" }, ...columns]}
          value={mapping.description === null ? NONE : String(mapping.description)}
          onChange={(v) => onMappingChange({ ...mapping, description: v === NONE ? null : Number(v) })}
        />
        <ColumnSelect
          id="map-amount-kind"
          label="รูปแบบยอดเงิน"
          options={[
            { value: "signed", label: "คอลัมน์เดียว (มี + / −)" },
            { value: "split", label: "แยกคอลัมน์ถอน / ฝาก" },
          ]}
          value={amount.kind}
          onChange={(v) =>
            setAmount(
              v === "split"
                ? { kind: "split", debit: amount.kind === "signed" ? amount.column : amount.debit, credit: amount.kind === "split" ? amount.credit : 0 }
                : { kind: "signed", column: amount.kind === "split" ? amount.debit : amount.column }
            )
          }
        />
        {amount.kind === "signed" ? (
          <>
            <ColumnSelect
              id="map-amount"
              label="จำนวนเงิน"
              options={columns}
              value={String(amount.column)}
              onChange={(v) => setAmount({ kind: "signed", column: Number(v) })}
            />
            <div className="space-y-1.5">
              <Label htmlFor="map-sign">ทิศทางยอด</Label>
              <div className="flex h-8 items-center gap-2">
                <Switch
                  id="map-sign"
                  checked={sign === "positive_is_expense"}
                  onCheckedChange={(checked) =>
                    onSignChange(checked ? "positive_is_expense" : "negative_is_expense")
                  }
                />
                <span className="text-sm text-muted-foreground">ยอดบวกคือรายจ่าย</span>
              </div>
            </div>
          </>
        ) : (
          <>
            <ColumnSelect
              id="map-debit"
              label="ถอน / รายจ่าย"
              options={columns}
              value={String(amount.debit)}
              onChange={(v) => setAmount({ ...amount, debit: Number(v) })}
            />
            <ColumnSelect
              id="map-credit"
              label="ฝาก / รายรับ"
              options={columns}
              value={String(amount.credit)}
              onChange={(v) => setAmount({ ...amount, credit: Number(v) })}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ColumnSelect({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={(v) => onChange(String(v))} items={options}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ---------- Preview ----------

function RowStatusBadge({ row }: { row: ImportRow }) {
  switch (row.kind) {
    case "ready":
      return <Badge className="bg-success-soft text-success-strong">พร้อมนำเข้า</Badge>;
    case "duplicate":
      return <Badge className="bg-warning-soft text-warning-strong">อาจซ้ำ</Badge>;
    case "skipped":
      return <Badge variant="secondary">ยอด 0 · ข้าม</Badge>;
    case "invalid":
      return <Badge variant="destructive">{row.reason}</Badge>;
  }
}

function DirectionBadge({ row }: { row: ImportRow }) {
  if (!isIncludable(row)) return null;
  return row.direction === "income" ? (
    <Badge variant="outline" className="border-success/40 text-success-strong">
      รายรับ
    </Badge>
  ) : (
    <Badge variant="outline">รายจ่าย</Badge>
  );
}

function RowAmount({ row }: { row: Exclude<ImportRow, { kind: "invalid" }> }) {
  if (!isIncludable(row)) return <>{formatCurrency(row.amount)}</>;
  return row.direction === "income" ? (
    <span className="text-success-strong">
      <SignedAmount sign="+" amount={row.amount} />
    </span>
  ) : (
    <SignedAmount sign="−" amount={row.amount} />
  );
}

function DuplicateNote({ row }: { row: ImportRow }) {
  if (row.kind !== "duplicate") return null;
  return (
    <p className="mt-0.5 text-xs text-warning-strong">
      ตรงกับ {row.match.label ?? "ไม่ระบุร้าน"} · {formatDate(row.match.date)} (
      {formatSourceLabel(row.match.source)})
    </p>
  );
}

const NATIVE_SELECT =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-11 dark:bg-input/30";

type ChoiceHandler = (row: IncludableRow, choice: RowChoice) => void;

// Native controls on purpose: a preview can hold hundreds of rows, and
// phones open their own picker for a native select.
function RowControls({
  row,
  onChoiceChange,
  className,
}: {
  row: ImportRow;
  onChoiceChange: ChoiceHandler;
  className?: string;
}) {
  if (!isIncludable(row)) return null;
  const label = `${row.description || "ไม่ระบุรายละเอียด"} ${formatCurrency(row.amount)}`;
  const select =
    row.direction === "expense"
      ? {
          value: row.category,
          options: CATEGORIES,
          label: `หมวดหมู่ของ ${label}`,
          change: (value: string) => {
            if (isCategory(value)) onChoiceChange(row, { include: row.include, direction: "expense", category: value });
          },
        }
      : {
          value: row.incomeType,
          options: INCOME_TYPES,
          label: `ประเภทรายรับของ ${label}`,
          change: (value: string) => {
            if (isIncomeType(value)) onChoiceChange(row, { include: row.include, direction: "income", incomeType: value });
          },
        };
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <select
        className={NATIVE_SELECT}
        value={select.value}
        onChange={(event) => select.change(event.target.value)}
        aria-label={select.label}
      >
        {select.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <label className="flex size-8 shrink-0 cursor-pointer items-center justify-center pointer-coarse:size-11">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={row.include}
          onChange={(event) => onChoiceChange(row, { ...choiceOf(row), include: event.target.checked })}
          aria-label={`นำเข้า ${label}`}
        />
      </label>
    </div>
  );
}

function PreviewRows({
  rows,
  onChoiceChange,
}: {
  rows: ImportRow[];
  onChoiceChange: ChoiceHandler;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">แถว</TableHead>
              <TableHead>วันที่</TableHead>
              <TableHead>รายละเอียด</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="w-56">หมวดหมู่หรือประเภท / นำเข้า</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.line} className={cn(!isIncludable(row) && "text-muted-foreground")}>
                <TableCell className="tabular-nums">{row.line}</TableCell>
                {row.kind === "invalid" ? (
                  <TableCell colSpan={3} className="max-w-96 truncate">
                    {row.text}
                  </TableCell>
                ) : (
                  <>
                    <TableCell className="whitespace-nowrap">{formatDate(row.date)}</TableCell>
                    <TableCell className="max-w-72">
                      <p className="truncate">{row.description || "—"}</p>
                      <DuplicateNote row={row} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      <RowAmount row={row} />
                    </TableCell>
                  </>
                )}
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    <DirectionBadge row={row} />
                    <RowStatusBadge row={row} />
                  </div>
                </TableCell>
                <TableCell>
                  <RowControls row={row} onChoiceChange={onChoiceChange} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li
            key={row.line}
            className={cn("rounded-lg border p-3", !isIncludable(row) && "text-muted-foreground")}
          >
            {row.kind === "invalid" ? (
              <p className="truncate text-sm">
                แถว {row.line} · {row.text}
              </p>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{row.description || "—"}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    แถว {row.line} · {formatDate(row.date)}
                  </p>
                  <DuplicateNote row={row} />
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums">
                  <RowAmount row={row} />
                </span>
              </div>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <DirectionBadge row={row} />
              <RowStatusBadge row={row} />
              <RowControls row={row} onChoiceChange={onChoiceChange} className="ml-auto w-full sm:w-auto" />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
