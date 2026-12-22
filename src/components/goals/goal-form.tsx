"use client";

import { useRef, useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { validateGoal, type SavingsGoalInput } from "@/lib/data/savings-goals";
import type { SavingsGoal } from "@/types/finance";

type Draft = { name: string; target: string; saved: string; date: string };
const toDraft = (goal: SavingsGoal | null): Draft => ({
  name: goal?.name ?? "",
  target: goal ? String(goal.targetAmount) : "",
  saved: goal ? String(goal.savedAmount) : "0",
  date: goal?.targetDate ?? "",
});

/** Create or edit a savings goal. Starts fresh each time it opens and asks before dropping unsaved input. */
export function GoalForm({ open, onOpenChange, goal, onSubmit }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: SavingsGoal | null;
  onSubmit: (input: SavingsGoalInput) => Promise<void>;
}) {
  // Remount the body on every open so the draft always starts from the goal being edited.
  return open ? <GoalFormBody key={goal?.id ?? "new"} onOpenChange={onOpenChange} goal={goal} onSubmit={onSubmit} /> : null;
}

function GoalFormBody({ onOpenChange, goal, onSubmit }: { onOpenChange: (open: boolean) => void; goal: SavingsGoal | null; onSubmit: (input: SavingsGoalInput) => Promise<void> }) {
  const initial = toDraft(goal);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = (key: keyof Draft) => (value: string) => setDraft(current => ({ ...current, [key]: value }));

  function changeOpen(next: boolean) {
    if (!next && dirty && !submitting) confirmation.request({ title: "Discard unsaved changes?", description: "What you entered in this form will not be saved", confirmLabel: "Discard", destructive: true, action: () => onOpenChange(false) });
    else if (!submitting) onOpenChange(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    setError("");
    let input: SavingsGoalInput;
    try {
      input = validateGoal({ name: draft.name, targetAmount: Number(draft.target), savedAmount: Number(draft.saved || "0"), targetDate: draft.date || null });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Some details are not valid");
      return;
    }
    lock.current = true;
    setSubmitting(true);
    try {
      await onSubmit(input);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save. Please try again");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  return <>
    <Dialog open onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{goal ? "Edit goal" : "Add savings goal"}</DialogTitle>
          <DialogDescription>Set how much you want to save and, if you have one, a target date. You will see how much to save each month</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={submitting}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>Cancel</Button>
              <Button type="submit">{submitting ? "Saving…" : goal ? "Save changes" : "Add goal"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <Field label="Goal name" id="goal-name" required>
            <Input maxLength={60} placeholder="e.g. Trip to Japan" value={draft.name} onChange={e => set("name")(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target amount" id="goal-target" required>
              <AmountInput placeholder="0.00" value={draft.target} onValueChange={({ value }) => set("target")(value)} />
            </Field>
            <Field label="Saved so far" id="goal-saved">
              <AmountInput value={draft.saved} onValueChange={({ value }) => set("saved")(value)} />
            </Field>
          </div>
          <Field label="Target date" id="goal-date" markOptional>
            <DatePicker id="goal-date" value={draft.date} onChange={set("date")} />
          </Field>
          {draft.date ? <Button type="button" variant="link" size="sm" className="self-start px-0" onClick={() => set("date")("")}>No target date</Button> : null}
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
  </>;
}
