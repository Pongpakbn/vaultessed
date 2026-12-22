import type { SavingsGoal } from "@/types/finance";
import { goalInputSchema } from "@/domain/schemas/goals";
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

export async function updateSavingsGoal(id: string, input: SavingsGoalInput): Promise<void> {
  const res = await api.goals[":id"].$patch({ param: { id }, json: validateGoal(input) });
  if (!res.ok) throw await fail(res);
}

export async function setSavingsGoalArchived(id: string, isArchived: boolean): Promise<void> {
  const res = await api.goals[":id"].$patch({ param: { id }, json: { isArchived } });
  if (!res.ok) throw await fail(res);
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  const res = await api.goals[":id"].$delete({ param: { id } });
  if (!res.ok) throw await fail(res);
}
