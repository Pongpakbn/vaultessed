import { OpenAPIHono } from "@hono/zod-openapi";

import { getDb } from "./db/client";
import { createScope } from "./db/user-scope";
import { errorHandler, notFoundHandler, validationHook } from "./middleware/error-handler";
import { verifyAuth, type VerifyAuth } from "./middleware/auth";
import { healthRoutes } from "./routes/health";
import { createGoalsRoutes } from "./routes/goals";
import { createAccountsRoutes, createRefundsRoutes, createTransactionsAnalysisRoutes, createTransfersRoutes } from "./routes/accounts";
import { createDashboardRoutes } from "./routes/dashboard";
import { createBudgetsRoutes, createProfileRoutes, createSettingsRoutes } from "./routes/settings";
import { createBillsRoutes, createInstallmentsRoutes } from "./routes/bills";
import { createExpensesRoutes, createIncomesRoutes, createStatementsRoutes } from "./routes/transactions";
import type { Scope } from "./db/user-scope";
import { createGoalsService, type GoalsService } from "./services/goals.service";
import { createAccountsService, type AccountsService } from "./services/accounts.service";
import { createSettingsService, type SettingsService } from "./services/settings.service";
import { createBillsService, type BillsService } from "./services/bills.service";
import { createTransactionsService, type TransactionsService } from "./services/transactions.service";

export const API_BASE = "/api/v1";

export type AppDeps = {
  verifyAuth: VerifyAuth;
  goals: GoalsService;
  transactions: TransactionsService;
  accounts: AccountsService;
  bills: BillsService;
  settings: SettingsService;
  /** Serve /openapi.json. Default: everywhere except production (set API_DOCS=1 to turn on). */
  docs: boolean;
};

/** Real dependencies. The database is opened on first use, so building the app needs no DATABASE_URL. */
export function defaultDeps(): AppDeps {
  const scope: Scope = (userId, fn) => createScope(getDb())(userId, fn);
  return {
    verifyAuth,
    goals: createGoalsService(scope),
    transactions: createTransactionsService(scope),
    accounts: createAccountsService(scope),
    bills: createBillsService(scope),
    settings: createSettingsService(scope),
    docs: process.env.NODE_ENV !== "production" || process.env.API_DOCS === "1",
  };
}

/** Builds the API. Everything it needs comes in through `deps`, so tests can pass their own. */
export function createApp(deps: AppDeps) {
  const app = new OpenAPIHono({ defaultHook: validationHook }).basePath(API_BASE);
  app.onError(errorHandler);
  app.notFound(notFoundHandler);

  const routes = app.route("/health", healthRoutes).route("/goals", createGoalsRoutes(deps.goals, deps.verifyAuth))
    .route("/expenses", createExpensesRoutes(deps.transactions, deps.verifyAuth))
    .route("/incomes", createIncomesRoutes(deps.transactions, deps.verifyAuth))
    .route("/statements", createStatementsRoutes(deps.transactions, deps.verifyAuth))
    .route("/accounts", createAccountsRoutes(deps.accounts, deps.verifyAuth))
    .route("/transfers", createTransfersRoutes(deps.accounts, deps.verifyAuth))
    .route("/transactions", createTransactionsAnalysisRoutes(deps.accounts, deps.verifyAuth))
    .route("/refunds", createRefundsRoutes(deps.accounts, deps.verifyAuth))
    .route("/bills", createBillsRoutes(deps.bills, deps.verifyAuth))
    .route("/installments", createInstallmentsRoutes(deps.bills, deps.verifyAuth))
    .route("/budgets", createBudgetsRoutes(deps.settings, deps.verifyAuth))
    .route("/settings", createSettingsRoutes(deps.settings, deps.verifyAuth))
    .route("/profile", createProfileRoutes(deps.settings, deps.verifyAuth))
    .route("/dashboard", createDashboardRoutes(deps.settings, deps.verifyAuth));

  if (deps.docs) {
    routes.doc31("/openapi.json", { openapi: "3.1.0", info: { title: "vaultessed API", version: "1.0.0" } });
  }
  return routes;
}

/** The API's route types, for `hono/client` (import it with `import type`). */
export type AppType = ReturnType<typeof createApp>;
