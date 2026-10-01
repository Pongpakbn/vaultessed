// Discord bot entrypoint for the finance dashboard (MVP).
//
// • Slash commands are registered ONLY by `npm run register`
//   (src/register-commands.ts) — starting the bot never creates
//   or refreshes commands, so restarts cannot duplicate them.
// • Guild-only: commands hold private financial data and answer
//   ephemeral, and the bot refuses guilds other than the configured
//   DISCORD_GUILD_ID.
// • Receipt images: MessageCreate with GuildMessages + the privileged
//   MessageContent intent — Discord blanks out `attachments` without
//   it. The bot reads attachment METADATA only (never message text);
//   enable the intent in the Developer Portal before starting.

import {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
} from "discord.js";

import { handleExpenseCommand } from "./commands/expense";
import { handleIncomeCommand } from "./commands/income";
import { handleReceiptMessage } from "./handlers/receipt-message";
import { loadConfig, loadEnvFile, type BotConfig } from "./lib/config";
import { isDuplicateInteraction } from "./lib/recent-interactions";

/** Loads config or exits with ONE readable line — no stack trace for a
 *  known, fixable startup problem. */
function loadConfigOrExit(): BotConfig {
  try {
    return loadConfig();
  } catch (error) {
    console.error(
      "[bot] startup failed:",
      error instanceof Error ? error.message : error
    );
    process.exit(1);
  }
}

loadEnvFile();
const config = loadConfigOrExit();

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
  console.log(`[bot] logged in as ${ready.user.tag}`);
  console.log(
    "[bot] reminder: register slash commands with `npm run register` — " +
      "they are NOT registered on startup"
  );
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // Ephemeral replies keep every path private, even in public channels.
  const replyPrivate = async (content: string) => {
    await interaction
      .reply({ content, flags: MessageFlags.Ephemeral })
      .catch((error) =>
        console.error(`[bot] reply failed for ${interaction.id}:`, error)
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
      console.warn(`[bot] duplicate interaction ${interaction.id} ignored`);
      return;
    }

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
    console.error(`[bot] interaction ${interaction.id} crashed:`, error);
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
    console.error(
      "[bot] receipt handler crashed:",
      error instanceof Error ? error.message : error
    );
  });
});

// A stray rejected promise must never kill the bot silently.
process.on("unhandledRejection", (reason) => {
  console.error("[bot] unhandled rejection:", reason);
});

client.login(config.discordBotToken).catch((error) => {
  // Never log the token itself — only the failure reason.
  console.error(
    "[bot] login failed:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
