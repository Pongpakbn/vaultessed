import type { SavingsGoal } from "@/types/finance";
import { goalInputSchema, type GoalPatch } from "@/domain/schemas/goals";
import { api, toApiError } from "@/lib/api-client";

// Savings goals (migration 037), served by the Hono API (src/server). The browser no longer queries the table.

/** Thrown when the database has not had migration 037 yet; the page shows install steps instead of an error. */
export class GoalsMigrationMissingError extends Error {
  constructor() {
    super("Migration 037 (savings goals) is not installed yet");
    this.name = "GoalsMigrationMissingError";
  }
}

export type SavingsGoalInput = { name: string; targetAmount: number; savedAmount: number; targetDate: string | null };

/** Same rules as the API (src/domain/schemas/goals.ts), in Thai, before a round trip. */
export function validateGoal(input: SavingsGoalInput): SavingsGoalInput {
  const result = goalInputSchema.safeParse(input);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "The goal details are not valid");
  return result.data;
}

/** Only what the form changed, so saving a new name cannot put back a saved amount that is out of date. */
export function goalChanges(goal: SavingsGoal, input: SavingsGoalInput): GoalPatch {
  const changes: GoalPatch = {};
  if (input.name !== goal.name) changes.name = input.name;
  if (input.targetAmount !== goal.targetAmount) changes.targetAmount = input.targetAmount;
  if (input.targetDate !== goal.targetDate) changes.targetDate = input.targetDate;
  if (input.savedAmount !== goal.savedAmount) {
    changes.savedAmount = input.savedAmount;
    changes.expectedSavedAmount = goal.savedAmount;
  }
  return changes;
}

async function fail(res: Response): Promise<Error> {
  const error = await toApiError(res);
  return error.code === "MIGRATION_MISSING" ? new GoalsMigrationMissingError() : error;
}

export async function getSavingsGoals(): Promise<SavingsGoal[]> {
  const res = await api.goals.$get();
  if (!res.ok) throw await fail(res);
  return res.json();
}

export async function createSavingsGoal(input: SavingsGoalInput): Promise<void> {
  const res = await api.goals.$post({ json: validateGoal(input) });
  if (!res.ok) throw await fail(res);
}

export async function updateSavingsGoal(id: string, changes: GoalPatch): Promise<void> {
  const res = await api.goals[":id"].$patch({ param: { id }, json: changes });
  if (!res.ok) throw await fail(res);
}

const MOVE_UNCONFIRMED = "We could not confirm that this was saved. Check the saved amount before you try again";

/**
 * Adds money to a goal, or takes it out with a negative amount. Sending it twice counts it twice, so when the answer is
 * lost (network, gateway) the message asks to check the amount first instead of inviting a retry.
 */
export async function moveSavingsGoalMoney(id: string, amount: number): Promise<void> {
  const res = await api.goals[":id"].money.$post({ param: { id }, json: { amount } }).catch(() => { throw new Error(MOVE_UNCONFIRMED); });
  if (res.ok) return;
  const error = await fail(res);
  throw res.status >= 500 && !(error instanceof GoalsMigrationMissingError) ? new Error(MOVE_UNCONFIRMED) : error;
}

export async function setSavingsGoalArchived(id: string, isArchived: boolean): Promise<void> {
  const res = await api.goals[":id"].$patch({ param: { id }, json: { isArchived } });
  if (!res.ok) throw await fail(res);
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  const res = await api.goals[":id"].$delete({ param: { id } });
  if (!res.ok) throw await fail(res);
}
