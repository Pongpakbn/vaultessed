import { and, asc, eq, sql } from "drizzle-orm";

import { AppError } from "../../domain/errors";
import { MAX_MONEY } from "../../domain/schemas/common";
import type { Goal, GoalInput, GoalPatch } from "../../domain/schemas/goals";
import type { Db } from "../db/client";
import { savingsGoals } from "../db/schema";

/** Data access for savings goals. Every method filters by `userId`: the connection role bypasses RLS. */
export type GoalsRepo = {
  list(userId: string): Promise<Goal[]>;
  find(userId: string, id: string): Promise<Goal | null>;
  create(userId: string, input: GoalInput): Promise<Goal>;
  /** Null when the goal is not there, or no longer holds `patch.expectedSavedAmount`. */
  update(userId: string, id: string, patch: GoalPatch): Promise<Goal | null>;
  /** Null when the goal is not there, or the result would be below 0 or over the ceiling. */
  moveMoney(userId: string, id: string, amount: number): Promise<Goal | null>;
  remove(userId: string, id: string): Promise<boolean>;
};

type Row = typeof savingsGoals.$inferSelect;

const toGoal = (row: Row): Goal => ({
  id: row.id,
  name: row.name,
  targetAmount: Number(row.targetAmount),
  savedAmount: Number(row.savedAmount),
  targetDate: row.targetDate,
  isArchived: row.isArchived,
});

const money = (value: number) => value.toFixed(2);

/** Postgres error code, whether or not the driver (or Drizzle) wrapped the error. */
function pgCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code ?? e?.cause?.code;
}

function translate(error: unknown): never {
  switch (pgCode(error)) {
    case "23505": throw AppError.conflict("A goal with this name already exists");
    case "42P01": throw new AppError("MIGRATION_MISSING", 503, "Migration 037 (savings goals) is not installed yet");
    default: throw error;
  }
}

export function createGoalsRepo(db: Db): GoalsRepo {
  const owned = (userId: string, id: string) => and(eq(savingsGoals.userId, userId), eq(savingsGoals.id, id));
  return {
    async list(userId) {
      try {
        const rows = await db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)).orderBy(asc(savingsGoals.createdAt), asc(savingsGoals.id));
        return rows.map(toGoal);
      } catch (error) { return translate(error); }
    },
    async find(userId, id) {
      try {
        const [row] = await db.select().from(savingsGoals).where(owned(userId, id));
        return row ? toGoal(row) : null;
      } catch (error) { return translate(error); }
    },
    async create(userId, input) {
      try {
        const [row] = await db.insert(savingsGoals).values({
          userId,
          name: input.name,
          targetAmount: money(input.targetAmount),
          savedAmount: money(input.savedAmount),
          targetDate: input.targetDate,
        }).returning();
        return toGoal(row);
      } catch (error) { return translate(error); }
    },
    async update(userId, id, patch) {
      const set: Partial<typeof savingsGoals.$inferInsert> = { updatedAt: new Date() };
      if (patch.name !== undefined) set.name = patch.name;
      if (patch.targetAmount !== undefined) set.targetAmount = money(patch.targetAmount);
      if (patch.savedAmount !== undefined) set.savedAmount = money(patch.savedAmount);
      if (patch.targetDate !== undefined) set.targetDate = patch.targetDate;
      if (patch.isArchived !== undefined) set.isArchived = patch.isArchived;
      const unchanged = patch.expectedSavedAmount === undefined ? undefined : eq(savingsGoals.savedAmount, money(patch.expectedSavedAmount));
      try {
        const [row] = await db.update(savingsGoals).set(set).where(and(owned(userId, id), unchanged)).returning();
        return row ? toGoal(row) : null;
      } catch (error) { return translate(error); }
    },
    async moveMoney(userId, id, amount) {
      // Added up and checked by the database in one statement: a total worked out from an earlier read would erase
      // money another device added in between.
      const total = sql`${savingsGoals.savedAmount} + ${money(amount)}::numeric`;
      try {
        const [row] = await db.update(savingsGoals)
          .set({ savedAmount: total, updatedAt: new Date() })
          .where(and(owned(userId, id), sql`${total} between 0 and ${MAX_MONEY}::numeric`))
          .returning();
        return row ? toGoal(row) : null;
      } catch (error) { return translate(error); }
    },
    async remove(userId, id) {
      try {
        const rows = await db.delete(savingsGoals).where(owned(userId, id)).returning({ id: savingsGoals.id });
        return rows.length > 0;
      } catch (error) { return translate(error); }
    },
  };
}
