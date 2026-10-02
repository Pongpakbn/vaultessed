// Discord bot entrypoint for the finance dashboard.
//
// • Slash commands are registered ONLY by `npm run register`
//   (src/register-commands.ts) — starting the bot never creates
//   or refreshes commands, so restarts cannot duplicate them.
// • Guild-only commands: financial data answers ephemeral, and the
//   bot refuses guilds other than the configured DISCORD_GUILD_ID.
// • Receipt images arrive via MessageCreate (GuildMessages + the
//   privileged MessageContent intent — Discord blanks `attachments`
//   without it; enable it in the Developer Portal before starting).
// • Production startup: every required variable is checked by NAME
//   only (never a value) and the process exits safely when one is
//   missing. Dev mode logs a warning and continues.
// • Shutdown: SIGINT/SIGTERM/uncaughtException all run the same
//   graceful path — stop the gateway, then exit. The Supabase client
//   is REST-over-fetch with no pool to drain.
//
// Logs are structured JSON (src/lib/logger.ts): ids, durations and
// error kinds only — never tokens, keys, image bytes, or amounts.

import {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
} from "discord.js";

import { handleExpenseCommand } from "./commands/expense";
import { handleIncomeCommand } from "./commands/income";
import { handleReceiptMessage } from "./handlers/receipt-message";
import {
  handleReviewButton,
  handleReviewModalSubmit,
  REVIEW_CUSTOM_ID_PREFIX,
} from "./handlers/receipt-review";
import {
  getOcrEnv,
  loadConfig,
  loadEnvFile,
  type BotConfig,
} from "./lib/config";
import {
  describeThrowable,
  logEvent,
  logFailure,
} from "./lib/logger";
import { isDuplicateInteraction } from "./lib/recent-interactions";

/** Loads config or exits with ONE readable line — no stack trace for a
 *  known, fixable startup problem. */
function loadConfigOrExit(): BotConfig {
  try {
    return loadConfig();
  } catch (error) {
    logFailure("startup_failed", {
      reason: error instanceof Error ? error.message : error,
    });
    process.exit(1);
  }
}

loadEnvFile();
const config = loadConfigOrExit();

// ---------- Production environment gate ----------
// Names only — values are never logged. In production a missing
// variable stops the process; in development it is a warning so the
// bot can still run partially configured.

const missingInProduction: string[] = [];
if (!config.supabaseUrl) missingInProduction.push("SUPABASE_URL");
if (!config.supabaseServiceRoleKey) {
  missingInProduction.push("SUPABASE_SERVICE_ROLE_KEY");
}
const ocrEnv = getOcrEnv();
if (!ocrEnv.apiKey) missingInProduction.push("OCR_API_KEY");

if (config.nodeEnv === "production" && missingInProduction.length > 0) {
  logFailure("startup_failed", {
    reason: "missing required environment variables",
    missing: missingInProduction,
    nodeEnv: config.nodeEnv,
  });
  process.exit(1);
}
if (missingInProduction.length > 0) {
  logFailure("startup_warning", {
    reason: "optional variables missing (required in production)",
    missing: missingInProduction,
  });
}
if (ocrEnv.provider !== "gemini") {
  logFailure("startup_warning", {
    reason: 'OCR_PROVIDER is not "gemini" — receipt OCR will fail',
    provider: ocrEnv.provider,
  });
}
if (config.appTimezone !== "Asia/Bangkok") {
  logFailure("startup_warning", {
    reason: 'APP_TIMEZONE other than "Asia/Bangkok" is not implemented',
    appTimezone: config.appTimezone,
  });
}

logEvent("bot_started", {
  nodeEnv: config.nodeEnv,
  guildId: config.discordGuildId,
  supabase: Boolean(config.supabaseUrl && config.supabaseServiceRoleKey),
  ocr: { provider: ocrEnv.provider, configured: Boolean(ocrEnv.apiKey) },
  timezone: config.appTimezone,
});

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    // Receipt images arrive as guild messages; MessageContent is
    // REQUIRED for attachment metadata (Discord empties `attachments`
    // without it). Enabled in the portal: Bot → Privileged Gateway
    // Intents → MESSAGE CONTENT INTENT.
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (ready) => {
  logEvent("bot_ready", {
    tag: ready.user.tag,
    userId: ready.user.id,
  });
  logEvent("reminder", {
    message: "register slash commands with `npm run register` — they are NOT registered on startup",
  });
});

// ---------- Gateway reconnect observability ----------
// discord.js reconnects/resumes on its own; these only make it visible.

client.on(Events.ShardDisconnect, (event, shardId) => {
  logFailure("gateway_disconnected", { shardId, code: event.code });
});
client.on(Events.ShardReconnecting, (shardId) => {
  logEvent("gateway_reconnecting", { shardId });
});
client.on(Events.ShardResume, (shardId, replayedEvents) => {
  logEvent("gateway_resumed", { shardId, replayedEvents });
});
client.on(Events.ShardError, (error, shardId) => {
  logFailure("gateway_error", { shardId, ...describeThrowable(error) });
});

client.on(Events.InteractionCreate, async (interaction) => {
  // Receipt review buttons + edit modal — these arrive from the DM
  // cards; authorization comes from the account link inside the
  // service (ownership + pending checks), not from the channel.
  if (interaction.isButton() || interaction.isModalSubmit()) {
    if (!interaction.customId.startsWith(REVIEW_CUSTOM_ID_PREFIX)) return;
    if (isDuplicateInteraction(interaction.id)) {
      logFailure("interaction_duplicate", { interactionId: interaction.id });
      return;
    }
    try {
      if (interaction.isButton()) {
        await handleReviewButton(interaction);
      } else {
        await handleReviewModalSubmit(interaction);
      }
    } catch (error) {
      // Handlers answer their own errors — this is the last-resort net.
      logFailure("interaction_failed", {
        interactionId: interaction.id,
        kind: "review",
        ...describeThrowable(error),
      });
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  // Ephemeral replies keep every path private, even in public channels.
  const replyPrivate = async (content: string) => {
    await interaction
      .reply({ content, flags: MessageFlags.Ephemeral })
      .catch((error) =>
        logFailure("interaction_failed", {
          interactionId: interaction.id,
          kind: "reply",
          ...describeThrowable(error),
        })
      );
  };

  try {
    if (!interaction.inGuild()) {
      await replyPrivate("ใช้คำสั่งนี้ได้เฉพาะในเซิร์ฟเวอร์เท่านั้น");
      return;
    }

    if (interaction.guildId !== config.discordGuildId) {
      await replyPrivate("บอทนี้ยังไม่เปิดใช้งานในเซิร์ฟเวอร์นี้");
      return;
    }

    if (isDuplicateInteraction(interaction.id)) {
      logFailure("interaction_duplicate", { interactionId: interaction.id });
      return;
    }

    logEvent("command_received", {
      interactionId: interaction.id,
      command: interaction.commandName,
      userId: interaction.user.id,
    });

    if (interaction.commandName === "expense") {
      await handleExpenseCommand(interaction);
      return;
    }

    if (interaction.commandName === "income") {
      await handleIncomeCommand(interaction);
      return;
    }

    // Command exists in Discord but not in this bot (stale registration).
    await replyPrivate("ยังไม่รองรับคำสั่งนี้ — ลอง /expense หรือ /income");
  } catch (error) {
    // Last-resort net: nothing may crash the process or leak a stack
    // trace into chat. Log server-side only.
    logFailure("interaction_failed", {
      interactionId: interaction.id,
      kind: "command",
      command: interaction.commandName,
      ...describeThrowable(error),
    });
    if (interaction.isRepliable()) {
      await replyPrivate("เกิดข้อผิดพลาด โปรดลองอีกครั้ง");
    }
  }
});

// Receipt images: any guild message carrying attachments. The handler
// itself ignores everything else (bots, plain text, DMs, other guilds)
// and answers privately — never in a public channel.
client.on(Events.MessageCreate, (message) => {
  handleReceiptMessage(message, config.discordGuildId).catch((error) => {
    logFailure("interaction_failed", {
      kind: "receipt_message",
      messageId: message.id,
      ...describeThrowable(error),
    });
  });
});

// ---------- Graceful shutdown ----------
// One path for SIGINT (Ctrl+C), SIGTERM (deploy platforms) and
// uncaughtException: close the Discord gateway so no new events
// arrive, then exit. The Supabase client is stateless REST — nothing
// to drain. Handlers are idempotent; a second signal force-exits.

let shuttingDown = false;
async function shutdown(reason: string, exitCode: number): Promise<void> {
  if (shuttingDown) {
    logFailure("shutdown_forced", { reason });
    process.exit(exitCode);
  }
  shuttingDown = true;
  logEvent("shutdown_started", { reason });
  try {
    await client.destroy();
  } catch (error) {
    logFailure("shutdown_warning", { ...describeThrowable(error) });
  }
  logEvent("shutdown_completed", { reason });
  process.exit(exitCode);
}

process.on("SIGINT", () => void shutdown("SIGINT", 0));
process.on("SIGTERM", () => void shutdown("SIGTERM", 0));
process.on("uncaughtException", (error) => {
  logFailure("uncaught_exception", describeThrowable(error));
  void shutdown("uncaughtException", 1);
});
// A stray rejected promise must never kill the bot silently.
process.on("unhandledRejection", (reason) => {
  logFailure("unhandled_rejection", describeThrowable(reason));
});

client.login(config.discordBotToken).catch((error) => {
  // Never log the token itself — only the failure reason.
  logFailure("startup_failed", {
    reason: "login failed",
    ...describeThrowable(error),
  });
  process.exitCode = 1;
});
