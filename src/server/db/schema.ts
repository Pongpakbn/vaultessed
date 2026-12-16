import { boolean, date, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Mirrors supabase/migrations/. The migrations stay the source of truth for DDL; this file only describes the
// columns the API reads and writes (constraints and indexes live in the database).

export const savingsGoals = pgTable("savings_goals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  targetAmount: numeric("target_amount", { precision: 12, scale: 2 }).notNull(),
  savedAmount: numeric("saved_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  targetDate: date("target_date", { mode: "string" }),
  isArchived: boolean("is_archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
