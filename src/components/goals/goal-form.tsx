"use client";

import { useRef, useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    if (!next && dirty && !submitting) confirmation.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "ข้อมูลที่กรอกในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: () => onOpenChange(false) });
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
      setError(cause instanceof Error ? cause.message : "ข้อมูลไม่ถูกต้อง");
      return;
    }
    lock.current = true;
    setSubmitting(true);
    try {
      await onSubmit(input);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  return <>
    <Dialog open onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{goal ? "แก้ไขเป้าหมาย" : "เพิ่มเป้าหมายออม"}</DialogTitle>
          <DialogDescription>ตั้งยอดที่อยากเก็บ และวันที่อยากได้ ถ้ามี ระบบจะบอกว่าต้องเก็บเดือนละเท่าไร</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {error ? <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p> : null}
          <fieldset disabled={submitting} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="goal-name">ชื่อเป้าหมาย <span className="text-feedback-danger-foreground">*</span></Label>
              <Input id="goal-name" maxLength={60} placeholder="เช่น เงินสำรองฉุกเฉิน หรือ เที่ยวญี่ปุ่น" value={draft.name} onChange={e => set("name")(e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="goal-target">ยอดเป้าหมาย (บาท) <span className="text-feedback-danger-foreground">*</span></Label>
                <Input id="goal-target" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={draft.target} onChange={e => set("target")(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-saved">เก็บแล้ว (บาท)</Label>
                <Input id="goal-saved" type="number" min="0" step="0.01" inputMode="decimal" value={draft.saved} onChange={e => set("saved")(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-date">อยากได้ภายในวันที่ (ไม่บังคับ)</Label>
              <DatePicker id="goal-date" value={draft.date} onChange={set("date")} />
              {draft.date ? <Button type="button" variant="link" size="sm" className="px-0" onClick={() => set("date")("")}>ไม่กำหนดวันที่</Button> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => changeOpen(false)}>ยกเลิก</Button>
              <Button type="submit">{submitting ? "กำลังบันทึก…" : goal ? "บันทึกการแก้ไข" : "เพิ่มเป้าหมาย"}</Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
  </>;
}
