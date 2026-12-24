import { AppError } from "../../domain/errors";
import { moneyMoveRefusal, type Goal, type GoalInput, type GoalPatch } from "../../domain/schemas/goals";
import type { Scope } from "../db/user-scope";
import { createGoalsRepo } from "../repositories/goals.repo";

/** Business orchestration for savings goals. Knows nothing about HTTP or Hono; each call runs as the signed-in user. */
export function createGoalsService(scope: Scope) {
  return {
    list: (userId: string): Promise<Goal[]> => scope(userId, (tx) => createGoalsRepo(tx).list(userId)),
    create: (userId: string, input: GoalInput): Promise<Goal> => scope(userId, (tx) => createGoalsRepo(tx).create(userId, input)),
    update: (userId: string, id: string, patch: GoalPatch): Promise<Goal> => scope(userId, async (tx) => {
      const repo = createGoalsRepo(tx);
      const goal = await repo.update(userId, id, patch);
      if (goal) return goal;
      if (!(await repo.find(userId, id))) throw AppError.notFound("This goal was not found");
      throw AppError.conflict("The saved amount has changed since you opened this form. Close it and edit the goal again");
    }),
    moveMoney: (userId: string, id: string, amount: number): Promise<Goal> => scope(userId, async (tx) => {
      const repo = createGoalsRepo(tx);
      const goal = await repo.moveMoney(userId, id, amount);
      if (goal) return goal;
      const current = await repo.find(userId, id);
      if (!current) throw AppError.notFound("This goal was not found");
      throw AppError.conflict(moneyMoveRefusal(current.savedAmount, amount));
    }),
    remove: (userId: string, id: string): Promise<void> => scope(userId, async (tx) => {
      if (!(await createGoalsRepo(tx).remove(userId, id))) throw AppError.notFound("This goal was not found");
    }),
  };
}

export type GoalsService = ReturnType<typeof createGoalsService>;
