// Registers the bot's slash commands as GUILD commands (instant,
// ideal for development). Run on demand:
//
//   npm run register
//
// Uses PUT on the application-guild-commands endpoint — a full sync
// that overwrites the guild's command set, so re-running never
// duplicates commands. The bot's own startup (src/index.ts) NEVER
// registers anything; this is the only registration path.
//
// Needs only the Discord variables (DISCORD_BOT_TOKEN,
// DISCORD_CLIENT_ID, DISCORD_GUILD_ID) — no database credentials.

import { REST, Routes } from "discord.js";

import { expenseCommand } from "./commands/expense";
import { incomeCommand } from "./commands/income";
import { loadConfig, loadEnvFile } from "./lib/config";

async function main(): Promise<void> {
  loadEnvFile();
  const config = loadConfig();

  const body = [expenseCommand.toJSON(), incomeCommand.toJSON()];

  const rest = new REST().setToken(config.discordBotToken);

  console.log(
    `[register] syncing ${body.length} guild command(s) ` +
      `(guild ${config.discordGuildId})…`
  );

  try {
    const result = (await rest.put(
      Routes.applicationGuildCommands(
        config.discordClientId,
        config.discordGuildId
      ),
      { body }
    )) as { id: string; name: string }[];

    for (const command of result) {
      console.log(`[register] ✓ /${command.name} (id ${command.id})`);
    }
    console.log("[register] done");
  } catch (error) {
    // Never log the token — only the failure reason, no stack trace.
    console.error(
      "[register] failed:",
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(
    "[register] unexpected failure:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
