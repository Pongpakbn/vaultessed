// Account flows on a throwaway user: set a new password on
// /reset-password, delete the account from /settings/security. Creates
// the user with the service key; the delete step is the cleanup, with a
// fallback admin delete if any step fails. Sends no email.
//   node .claude/skills/verify/helpers/drive-account.mjs [baseUrl]
import { execSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";

process.loadEnvFile(".env.local");
const BASE = process.argv[2] ?? "http://localhost:4000";
const PORT = 9338;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });

const email = `account.drive.${randomUUID().slice(0, 8)}@e2etest.local`;
const username = `drive.${randomUUID().slice(0, 8)}`;
const password = randomBytes(12).toString("base64url");
const newPassword = randomBytes(12).toString("base64url");
let userId = null;
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };

const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `va-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
try {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username } });
  if (error) throw new Error(`createUser: ${error.message}`);
  userId = data.user.id;
  await admin.from("expenses").insert({ user_id: userId, amount: 1, expense_date: "2026-10-01", category: "อาหาร", source: "web", status: "confirmed" });

  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const page = await browser.contexts()[0].newPage();
  page.on("response", (r) => { if (r.status() >= 400) console.log(`HTTP ${r.status()} ${r.request().method()} ${r.url().split("?")[0]} @ ${page.url()}`); });
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1280, height: 1400 });

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  assert((await page.locator("a[href='/forgot-password']").count()) === 1, "login links to forgot password");
  await page.fill("#login-username", username);
  await page.fill("#login-password", password);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });

  await page.goto(`${BASE}/reset-password`, { waitUntil: "networkidle" });
  await page.fill("#reset-password", newPassword);
  await page.fill("#reset-password-confirm", newPassword + "x");
  await page.click("button[type=submit]");
  await page.waitForSelector("#reset-password-confirm-error:has-text('The two passwords do not match')");
  await page.fill("#reset-password-confirm", newPassword);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  const oldLogin = await anon().auth.signInWithPassword({ email, password });
  const newLogin = await anon().auth.signInWithPassword({ email, password: newPassword });
  assert(oldLogin.error && !newLogin.error, "new password works and the old one no longer does");

  await page.goto(`${BASE}/settings/security`, { waitUntil: "networkidle" });
  await page.click("text=Delete account");
  await page.fill("#delete-account-email", "someone.else@e2etest.local");
  assert(await page.locator("button:has-text('Delete account permanently')").isDisabled(), "delete stays disabled for another email");
  await page.fill("#delete-account-email", email.toUpperCase());
  await page.screenshot({ path: `${EVIDENCE}/account-delete-dialog.png` });
  await page.click("button:has-text('Delete account permanently')");
  await page.waitForURL(`${BASE}/login`, { timeout: 30_000 });
  const gone = await admin.auth.admin.getUserById(userId);
  const { data: rows } = await admin.from("expenses").select("id").eq("user_id", userId);
  assert(gone.error && rows.length === 0, "account and its expenses are deleted, user lands on /login");
  userId = null;

  const fresh = await browser.newContext();
  const out = await fresh.newPage();
  await out.goto(`${BASE}/reset-password`, { waitUntil: "networkidle" });
  await out.waitForSelector("text=This sign-in link no longer works", { timeout: 15_000 });
  assert(true, "reset page without a session points to a new link");
  await out.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  await out.click("button[type=submit]");
  await out.waitForSelector("#forgot-email-error:has-text('กรุณากรอกอีเมล')");
  assert(true, "forgot password page renders and validates (no email sent)");
  await fresh.close();

  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
  browser.close();
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  if (userId) await admin.auth.admin.deleteUser(userId);
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
