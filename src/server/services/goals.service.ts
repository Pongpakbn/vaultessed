import { AppError } from "../../domain/errors";
import type { Goal, GoalInput, GoalPatch } from "../../domain/schemas/goals";
import type { Scope } from "../db/user-scope";
import { createGoalsRepo } from "../repositories/goals.repo";

/** Business orchestration for savings goals. Knows nothing about HTTP or Hono; each call runs as the signed-in user. */
export function createGoalsService(scope: Scope) {
  return {
    list: (userId: string): Promise<Goal[]> => scope(userId, (tx) => createGoalsRepo(tx).list(userId)),
    create: (userId: string, input: GoalInput): Promise<Goal> => scope(userId, (tx) => createGoalsRepo(tx).create(userId, input)),
    update: (userId: string, id: string, patch: GoalPatch): Promise<Goal> => scope(userId, async (tx) => {
      const goal = await createGoalsRepo(tx).update(userId, id, patch);
      if (!goal) throw AppError.notFound("ไม่พบเป้าหมายนี้");
      return goal;
    }),
    remove: (userId: string, id: string): Promise<void> => scope(userId, async (tx) => {
      if (!(await createGoalsRepo(tx).remove(userId, id))) throw AppError.notFound("ไม่พบเป้าหมายนี้");
    }),
  };
}

export type GoalsService = ReturnType<typeof createGoalsService>;
