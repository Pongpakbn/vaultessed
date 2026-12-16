import { AppError } from "../../domain/errors";
import type { Goal, GoalInput, GoalPatch } from "../../domain/schemas/goals";
import type { GoalsRepo } from "../repositories/goals.repo";

/** Business orchestration for savings goals. Knows nothing about HTTP, Hono or SQL. */
export function createGoalsService(repo: GoalsRepo) {
  return {
    list: (userId: string): Promise<Goal[]> => repo.list(userId),
    create: (userId: string, input: GoalInput): Promise<Goal> => repo.create(userId, input),
    async update(userId: string, id: string, patch: GoalPatch): Promise<Goal> {
      const goal = await repo.update(userId, id, patch);
      if (!goal) throw AppError.notFound("ไม่พบเป้าหมายนี้");
      return goal;
    },
    async remove(userId: string, id: string): Promise<void> {
      if (!(await repo.remove(userId, id))) throw AppError.notFound("ไม่พบเป้าหมายนี้");
    },
  };
}

export type GoalsService = ReturnType<typeof createGoalsService>;
