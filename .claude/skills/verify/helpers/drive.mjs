// Drive the real app as a user and prove the primary path. Spawns its
// own headless Edge over CDP (never an existing browser), asserts
// every step, screenshots to evidence/, and cleans up after itself —
// including on failure. Exit 0 only when every assertion held.
import { execSync, spawn } from "node:child_process";
import { accessSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { api, BASE, signIn } from "./session.mjs";
import { fileURLToPath } from "node:url";

const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const EDGE_PORT = 9333;
const MERCHANT = "verify drive";

mkdirSync(EVIDENCE, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

function findEdge() {
  const candidates = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ];
  for (const path of candidates) {
    try {
      accessSync(path);
      return path;
    } catch {}
  }
  return null;
}

const profileDir = join(tmpdir(), `verify-edge-${Date.now()}`);
const edgePath = findEdge();
if (!edgePath) {
  console.error("FAIL setup: Microsoft Edge not found");
  process.exit(1);
}
const edge = spawn(edgePath, [
  "--headless=new",
  "--disable-gpu",
  `--remote-debugging-port=${EDGE_PORT}`,
  `--user-data-dir=${profileDir}`,
  "--no-first-run",
  "about:blank",
], { stdio: "ignore" });

const consoleErrors = [];
let page;
let failed = false;

const ok = (msg) => console.log(`PASS ${msg}`);
const fail = (msg) => {
  console.error(`FAIL ${msg}`);
  failed = true;
  throw new Error(msg);
};

try {
  // Wait for the CDP endpoint.
  let up = false;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${EDGE_PORT}/json/version`);
      if (res.ok) { up = true; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!up) fail("setup: Edge CDP endpoint never answered");

  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${EDGE_PORT}`);
  const context = browser.contexts()[0] ?? (await browser.newContext());
  page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("React DevTools")) {
      consoleErrors.push(m.text().slice(0, 200));
    }
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Signed out, a hosted app sends the browser to sign-in. On local-stack.mjs everyone is signed in already.
  const signedOut = await fetch(`${BASE}/`, { redirect: "manual" });
  if (signedOut.headers.get("location")?.includes("/auth/login")) ok("signed out: / redirects to /auth/login");
  else if (new URL(BASE).hostname === "localhost") console.log("SKIP signed out: this local app has no sign-in page");
  else fail(`signed out: / answered ${signedOut.status}, not a redirect to /auth/login`);
  await signIn(page);
  ok("signed in, on the dashboard with a session");
  await removeOwnExpenses(); // left behind by a run that was cut short

  // 2. Real data on the dashboard (not skeletons): the income card holds an amount.
  await page.waitForFunction(() => !document.querySelector("[aria-busy=true], [data-slot=skeleton]"), null, { timeout: 30_000 });
  const income = page.locator("[data-slot=stat-card]", { hasText: "Income this cycle" });
  await income.waitFor({ timeout: 30_000 });
  if (!(await income.innerText()).includes("฿")) fail("dashboard: the income card has no amount");
  ok("dashboard: month cards rendered with amounts");
  await page.screenshot({ path: `${EVIDENCE}/dashboard-${stamp}.png` });

  // 3. Charts live on the reports page (lazy chunks — poll until at least 2 appear).
  await page.click("a[href='/reports']:visible");
  await page.waitForURL("**/reports", { timeout: 30_000 });
  await page.waitForSelector("text=Net", { timeout: 30_000 });
  ok("reports: summary card rendered");
  let charts = 0;
  for (let i = 0; i < 30; i++) {
    charts = await page.locator("svg.recharts-surface").count();
    if (charts >= 2) break;
    await page.waitForTimeout(500);
  }
  if (charts < 2) fail(`reports: expected ≥2 charts, found ${charts}`);
  ok(`reports: ${charts} charts rendered`);
  await page.screenshot({ path: `${EVIDENCE}/reports-${stamp}.png` });

  // 4. Create an expense through the real form.
  await page.click("a[href='/expenses']:visible");
  await page.waitForURL("**/expenses", { timeout: 30_000 });
  await page.click("button:has-text('Add cash entry'):visible");
  await page.fill("#expense-amount", "77");
  await page.fill("#expense-merchant", MERCHANT);
  await page.click("#expense-category");
  await page.click("[role=option]:has-text('Food')");
  await page.click("div[role=dialog] button[type=submit]");

  // 5. The write landed: success message + the row is visible.
  await page.waitForSelector("li[data-tone]:has-text('Expense added')", { timeout: 10_000 });
  ok("expense form: success message shown");
  await page.waitForSelector(`text=${MERCHANT}`, { timeout: 10_000 });
  ok("expense table: new row visible");
  await page.screenshot({ path: `${EVIDENCE}/expenses-${stamp}.png` });

  // 6. Console stayed clean.
  if (consoleErrors.length > 0) {
    fail(`console errors: ${consoleErrors.length} — first: ${consoleErrors[0]}`);
  }
  ok("console: no errors");

} catch (error) {
  if (page) {
    await page.screenshot({ path: `${EVIDENCE}/failure-${stamp}.png` }).catch(() => {});
  }
  console.error("FAILED:", error.message);
  failed = true; // a step that timed out counts too, not only the ones that called fail()
} finally {
  // Before the browser goes: the delete runs in its signed-in page.
  await removeOwnExpenses().then((n) => console.log(`cleanup: removed ${n} "${MERCHANT}" expense(s)`)).catch((error) => { console.error(`FAIL cleanup: ${error.message}`); failed = true; });
  killEdge();
  await new Promise((r) => setTimeout(r, 500));
  try {
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (error) {
    console.warn(`cleanup: profile dir left behind (${error.code})`);
  }
}

/** Deletes the expenses this helper creates, through the app and as the signed-in user. Returns how many. */
async function removeOwnExpenses() {
  if (!page) return 0;
  const own = (await api(page, "GET", "/expenses?scope=all")).filter((row) => row.merchantName === MERCHANT);
  for (const row of own) await api(page, "DELETE", `/expenses/${row.id}`);
  return own.length;
}

// On Windows the headless browser detaches from the launcher, so
// killing `edge` leaves it running on the port; kill whoever listens.
function killEdge() {
  edge.kill();
  if (process.platform !== "win32") return;
  const lines = execSync("netstat -ano -p tcp").toString().split("\n");
  for (const line of lines) {
    if (line.includes(`127.0.0.1:${EDGE_PORT} `) && line.includes("LISTENING")) {
      const pid = line.trim().split(/\s+/).pop();
      try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" }); } catch {}
    }
  }
}

process.exit(failed ? 1 : 0);
