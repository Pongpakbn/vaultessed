import type { SavingsGoal } from "@/types/finance";

export type GoalProgress = {
  /** saved / target × 100, not clamped (can pass 100). */
  percent: number;
  remaining: number;
  done: boolean;
  /** Whole months from this month to the target month, at least 1; null without a target date. */
  monthsLeft: number | null;
  /** remaining / monthsLeft, rounded up to the satang; null without a date, 0 when done. */
  perMonth: number | null;
  /** Target date already passed and the goal is not reached. */
  overdue: boolean;
};

const toSatang = (value: number) => Math.round(value * 100);

/** Progress for one goal on `today` (YYYY-MM-DD, Bangkok). */
export function goalProgress(goal: Pick<SavingsGoal, "targetAmount" | "savedAmount" | "targetDate">, today: string): GoalProgress {
  const remainingSatang = Math.max(0, toSatang(goal.targetAmount) - toSatang(goal.savedAmount));
  const done = remainingSatang === 0;
  const percent = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;
  if (!goal.targetDate) return { percent, remaining: remainingSatang / 100, done, monthsLeft: null, perMonth: null, overdue: false };
  const [ty, tm] = today.split("-").map(Number);
  const [gy, gm] = goal.targetDate.split("-").map(Number);
  const overdue = !done && goal.targetDate < today;
  // Counting the current month: a goal due later this month still has this month to save.
  const monthsLeft = Math.max(1, (gy - ty) * 12 + (gm - tm) + 1);
  const perMonth = done ? 0 : Math.ceil(remainingSatang / monthsLeft) / 100;
  return { percent, remaining: remainingSatang / 100, done, monthsLeft, perMonth, overdue };
}
