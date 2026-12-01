// Runs Vitest from the canonical spelling of the project directory.
//
// Windows: a terminal (VS Code's, for one) can start in "c:\..." while Vitest canonicalises its root to "C:\...".
// Test files then import a second copy of Vitest under the other spelling, and every file fails with
// "Cannot read properties of undefined (reading 'config')". Starting Vitest from the realpath avoids the split.
// Elsewhere the realpath is the same directory, so this is a plain pass-through.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const cwd = realpathSync.native(process.cwd());
const cli = path.join(cwd, "node_modules", "vitest", "vitest.mjs");
const { status, signal } = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(status ?? (signal ? 1 : 0));
