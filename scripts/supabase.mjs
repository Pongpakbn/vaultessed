// Runs the Supabase CLI against the linked project with credentials
// from .env.local (SUPABASE_ACCESS_TOKEN, SUPABASE_DB_PASSWORD), which
// the CLI does not read on its own.
//
//   npm run db -- migration list      local vs remote migration state
//   npm run db -- db push             apply new migrations (guarded)
//
// Guards, because 001 and 003-007 start with DROP TABLE:
//   • `db push` first runs a dry run and refuses if it would apply any
//     of those files (the remote history was never recorded or got
//     lost; repair it with `migration repair --status applied`).
//   • `db reset` is refused outright: against a linked project it wipes
//     production data.

import { spawnSync } from "node:child_process";

process.loadEnvFile(".env.local");

const DESTRUCTIVE = ["001_", "003_", "004_", "005_", "006_", "007_"];
const args = process.argv.slice(2);

function supabase(cliArgs, capture = false) {
  const result = spawnSync("supabase", cliArgs, {
    shell: true,
    encoding: "utf8",
    stdio: capture ? ["inherit", "pipe", "pipe"] : "inherit",
  });
  if (capture) {
    process.stdout.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
  }
  return result;
}

if (args[0] === "db" && args[1] === "reset") {
  console.error("Refused: `db reset` wipes the linked production database.");
  process.exit(1);
}

if (args[0] === "db" && args[1] === "push" && !args.includes("--dry-run")) {
  const dry = supabase(["db", "push", "--dry-run"], true);
  if (dry.status !== 0) process.exit(dry.status ?? 1);
  const output = `${dry.stdout}\n${dry.stderr}`;
  const hits = DESTRUCTIVE.filter((prefix) => output.includes(prefix));
  if (hits.length > 0) {
    console.error(
      `Refused: the push would re-run ${hits.join(", ")}*, which DROP tables. ` +
        "Mark them applied first: npm run db -- migration repair --status applied <versions>"
    );
    process.exit(1);
  }
}

process.exit(supabase(args).status ?? 1);
