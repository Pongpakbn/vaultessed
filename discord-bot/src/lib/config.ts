// Environment loading + validation. Fails fast at startup with a
// readable message naming what is missing — values are NEVER logged.
//
// This round is validation-only: only the Discord variables are
// required, so the bot starts and registers commands with NO database
// credentials. Supabase variables are parsed when present and held
// for the database round.
//
// getOcrEnv moved to the shared OCR core (@shared/lib/ocr/receipt-ocr)
// and is re-exported below — the LINE webhook reads the same env names.

export type BotConfig = {
  discordBotToken: string;
  discordClientId: string;
  discordGuildId: string;
  /** Set only when SUPABASE_URL is present. */
  supabaseUrl: string | null;
  /** Set only when SUPABASE_SERVICE_ROLE_KEY is present. */
  supabaseServiceRoleKey: string | null;
  /** APP_TIMEZONE — only "Asia/Bangkok" is implemented in this version. */
  appTimezone: string;
  /** NODE_ENV as seen at startup ("development" when unset). */
  nodeEnv: string;
}

const REQUIRED_KEYS = [
  "DISCORD_BOT_TOKEN",
  "DISCORD_CLIENT_ID",
  "DISCORD_GUILD_ID",
] as const;

/** A trimmed non-empty value, or null when unset/blank. */
function optionalValue(env: NodeJS.ProcessEnv, key: string): string | null {
  const value = env[key]?.trim();
  return value ? value : null;
}

/**
 * Loads ./.env into process.env when present (Node ≥ 20.12), then
 * returns the merged environment. Real environment variables keep
 * working without a .env file.
 */
export function loadEnvFile(): void {
  try {
    process.loadEnvFile();
  } catch {
    // No .env next to the cwd (or unreadable) — rely on the real env.
  }
}

/**
 * Validates and returns the bot configuration.
 * Throws an Error listing every missing variable — thrown at startup
 * and by `npm run register`, before anything can half-start.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): BotConfig {
  const missing = REQUIRED_KEYS.filter((key) => !env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}. ` +
        "Copy discord-bot/.env.example to discord-bot/.env and fill it in."
    );
  }

  return {
    discordBotToken: env.DISCORD_BOT_TOKEN!.trim(),
    discordClientId: env.DISCORD_CLIENT_ID!.trim(),
    discordGuildId: env.DISCORD_GUILD_ID!.trim(),
    supabaseUrl: optionalValue(env, "SUPABASE_URL"),
    supabaseServiceRoleKey: optionalValue(env, "SUPABASE_SERVICE_ROLE_KEY"),
    appTimezone: env.APP_TIMEZONE?.trim() || "Asia/Bangkok",
    nodeEnv: env.NODE_ENV?.trim() || "development",
  };
}

// ---------- OCR environment (shared with the LINE webhook) ----------

export { getOcrEnv } from "@shared/lib/ocr/receipt-ocr";
