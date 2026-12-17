"use client";

import { Disclosure, Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, Tabs, TabsContent, TabsList, TabsTrigger } from "@pongpakbn/ui";
import { TrashIcon } from "@pongpakbn/icons";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { IncomeForm } from "@/components/incomes/income-form";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { TransactionAnalysisPanel } from "@/components/shared/transaction-analysis-panel";
import { TransactionDetails } from "@/components/shared/transaction-details";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { isStatementRecord } from "@/lib/statement-record";
import { expensesErrorMessage } from "@/hooks/use-expenses-source";
import { incomesErrorMessage } from "@/hooks/use-incomes-source";
import { applyDemoEdit } from "@/lib/demo-accounts";
import { saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { deleteExpense, updateExpense } from "@/lib/data/expenses";
import { deleteIncome, updateIncome } from "@/lib/data/incomes";
import { setDemoExpenses, setDemoIncomes } from "@/lib/demo-ledger";
import { formatCurrency } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { Expense, ExpenseInput, Income, IncomeInput } from "@/types/finance";

type Tab = "details" | "edit" | "analyze";

/**
 * One way to open a transaction, on every page that lists them (a card, /expenses, /incomes, /calendar): a drawer from
 * the right with tabs for its details, editing (typed entries only: a Statement row keeps its original) and its
 * category / transfer / refund, so nothing opens on top of anything else. Delete stays a button with its own confirmation, since it cannot
 * be undone. The forms are the same ones /expenses and /incomes use, drawn without their dialog.
 * Switching tabs (or closing) while something is half-filled asks first, because the other tab starts fresh.
 * The write steps mirror those pages' handlers (edit and delete only; adding stays there).
 * Real data is not patched locally: `onChanged` reloads it. The demo ledger is shared, so it updates by itself.
 */
export function TransactionDrawer({ row, demo, onClose, onChanged, knownExpenses, layout = "tabs" }: { row: Expense | Income; demo: boolean; /** "sections": details on top, edit and category as folding sections below (a trial, on /expenses only). Default "tabs". */ layout?: "tabs" | "sections"; onClose: () => void; onChanged: () => void; /** Lets the edit form warn about a duplicate of an expense already in the list. */ knownExpenses?: Expense[] }) {
  const [tab, setTab] = useState<Tab>("details");
  const [deleting, setDeleting] = useState(false);
  // A ref, not state: a save sets this to false and closes in the same tick, and the close must see the new value.
  const dirtyRef = useRef(false);
  const markDirty = useCallback((value: boolean) => { dirtyRef.current = value; }, []);
  const discard = useConfirmedAction();
  const isExpense = "expenseDate" in row;
  const editable = !isStatementRecord(row);

  /** Runs `proceed` now, or after the user agrees to drop what they typed. */
  function guarded(proceed: () => void) {
    if (!dirtyRef.current) { proceed(); return; }
    discard.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "สิ่งที่แก้ไว้ในส่วนนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: () => { markDirty(false); proceed(); } });
  }
  const showTab = (next: Tab) => { markDirty(false); setTab(next); };

  async function saveEdit(values: ExpenseInput | IncomeInput) {
    if (demo) {
      if (isExpense) setDemoExpenses(rows => rows.map(item => item.id === row.id ? applyDemoEdit(item, values as ExpenseInput) : item));
      else setDemoIncomes(rows => rows.map(item => item.id === row.id ? applyDemoEdit(item, values as IncomeInput) : item));
      notify.success("แก้ไขรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }
    try {
      const { accountId: nextAccountId, ...changes } = values;
      if (isExpense) await updateExpense(row.id, changes as Omit<ExpenseInput, "accountId">);
      else await updateIncome(row.id, changes as Omit<IncomeInput, "accountId">);
      // The saved analysis can override the category column. When it does, keep it in step with the form, otherwise the
      // list (which shows the override) would not change after the user edits the category.
      const formCategory = isExpense ? (values as ExpenseInput).category : (values as IncomeInput).incomeType;
      const nextCategory = row.analysis?.category != null ? formCategory : row.analysis?.category ?? null;
      const categoryChanged = nextCategory !== (row.analysis?.category ?? null);
      // The account lives in the analysis block, so it is saved there, keeping the row's cut-off treatment.
      if (nextAccountId !== undefined || categoryChanged) await saveTransactionAnalysis(isExpense ? "expense" : "income", row.id, nextCategory, nextAccountId !== undefined ? nextAccountId : row.analysis?.accountId ?? null, row.analysis?.balanceTreatment ?? null);
      onChanged();
      notify.success("บันทึกการแก้ไขเรียบร้อย");
    } catch (error) {
      throw new Error(isExpense ? expensesErrorMessage(error) : incomesErrorMessage(error)); // the form keeps its values and shows this
    }
  }

  async function confirmDelete() {
    if (demo) {
      if (isExpense) setDemoExpenses(rows => rows.filter(item => item.id !== row.id));
      else setDemoIncomes(rows => rows.filter(item => item.id !== row.id));
      notify.success("ลบรายการแล้ว (โหมดตัวอย่าง)");
      onClose();
      return;
    }
    try {
      if (isExpense) await deleteExpense(row.id); else await deleteIncome(row.id);
      notify.success(isExpense ? "ลบรายจ่ายเรียบร้อย" : "ลบรายรับเรียบร้อย");
      onChanged();
      onClose();
    } catch (error) {
      notify.error(isExpense ? expensesErrorMessage(error) : incomesErrorMessage(error));
      throw error; // the dialog stays open on failure
    }
  }

  const name = isExpense ? row.merchantName ?? "ไม่ระบุ" : row.source ?? "ไม่ระบุ";
  return <>
    <Drawer open={!deleting} onOpenChange={next => { if (!next) guarded(onClose); }}>
      <DrawerContent side="right" size={layout === "sections" ? "md" : "lg"}>
        <DrawerHeader><DrawerTitle>รายละเอียด{isExpense ? "รายจ่าย" : "รายรับ"}</DrawerTitle><DrawerDescription>{layout === "sections" ? "ดูรายการนี้ แล้วกางส่วนที่ต้องการแก้ไขหรือจัดหมวด" : "ดู แก้ไข หรือจัดหมวดรายการนี้โดยไม่ต้องออกจากหน้านี้"}</DrawerDescription></DrawerHeader>
        {layout === "sections" ? (<DrawerBody>
          <div className="flex flex-col gap-4">
            <TransactionDetails row={row} />
            <div className="flex flex-col gap-2">
              {editable ? <Disclosure summary="แก้ไขรายการ" open={tab === "edit"} onOpenChange={open => guarded(() => showTab(open ? "edit" : "details"))}>
                <div className="pt-3">
              {isExpense
                ? <ExpenseForm key={row.id} panel open knownExpenses={knownExpenses} onOpenChange={next => { if (!next) showTab("details"); }} onDirtyChange={markDirty} expense={row} onSubmit={saveEdit} />
                : <IncomeForm key={row.id} panel open onOpenChange={next => { if (!next) showTab("details"); }} onDirtyChange={markDirty} income={row} onSubmit={saveEdit} />}
                </div>
              </Disclosure> : null}
              <Disclosure summary="จัดหมวด เงินโอน หรือเงินคืน" open={tab === "analyze"} onOpenChange={open => guarded(() => showTab(open ? "analyze" : "details"))}>
                <div className="pt-3">
                  <TransactionAnalysisPanel key={row.id} row={row} direction={isExpense ? "expense" : "income"} demo={demo} onDirtyChange={markDirty}
                    onClose={() => guarded(() => showTab("details"))} onSaved={message => { markDirty(false); notify.success(message); onChanged(); }} />
                </div>
              </Disclosure>
            </div>
            <div className="border-t pt-4"><Button variant="ghost" className="text-feedback-danger-foreground" onClick={() => setDeleting(true)}><TrashIcon className="size-4" aria-hidden="true" />ลบรายการ…</Button></div>
          </div>
        </DrawerBody>) : (
        <DrawerBody>
          <Tabs value={tab} onValueChange={value => { if (value !== tab) guarded(() => showTab(value as Tab)); }}>
            <TabsList aria-label="ส่วนของรายการนี้">
              <TabsTrigger value="details">รายละเอียด</TabsTrigger>
              {editable ? <TabsTrigger value="edit">แก้ไข</TabsTrigger> : null}
              <TabsTrigger value="analyze">จัดหมวด</TabsTrigger>
            </TabsList>
            <TabsContent value="details" className="mt-4"><TransactionDetails row={row} actions={{ onDelete: () => setDeleting(true) }} /></TabsContent>
            {editable ? <TabsContent value="edit" className="mt-4">
              {isExpense
                ? <ExpenseForm key={row.id} panel open knownExpenses={knownExpenses} onOpenChange={next => { if (!next) showTab("details"); }} onDirtyChange={markDirty} expense={row} onSubmit={saveEdit} />
                : <IncomeForm key={row.id} panel open onOpenChange={next => { if (!next) showTab("details"); }} onDirtyChange={markDirty} income={row} onSubmit={saveEdit} />}
            </TabsContent> : null}
            <TabsContent value="analyze" className="mt-4">
              <TransactionAnalysisPanel key={row.id} row={row} direction={isExpense ? "expense" : "income"} demo={demo} onDirtyChange={markDirty}
                onClose={() => guarded(() => showTab("details"))} onSaved={message => { markDirty(false); notify.success(message); onChanged(); }} />
            </TabsContent>
          </Tabs>
        </DrawerBody>
        )}
      </DrawerContent>
    </Drawer>
    <ConfirmDeleteDialog open={deleting} onOpenChange={next => { if (!next) setDeleting(false); }} title={isExpense ? "ลบรายจ่าย" : "ลบรายรับ"}
      description={`ต้องการลบรายการ "${name}" จำนวน ${formatCurrency(row.amount)} หรือไม่? การลบไม่สามารถย้อนกลับได้`} onConfirm={confirmDelete} />
    {discard.confirmation}
  </>;
}
