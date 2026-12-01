// Drive the real app as a user and prove the primary path. Spawns its
// own headless Edge over CDP (never an existing browser), asserts
// every step, screenshots to evidence/, and cleans up after itself —
// including on failure. Exit 0 only when every assertion held.
import { execSync, spawn } from "node:child_process";
import { accessSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

const BASE = process.env.VERIFY_BASE_URL ?? "http://localhost:4000";
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const EDGE_PORT = 9333;
const EMAIL = "verify.bot@e2etest.local";
const USERNAME = "verify.bot";
const PASSWORD = "VerifyBot1234!";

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

  // 1. Login lands on the dashboard.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", USERNAME);
  await page.fill("#login-password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  ok("login → /");

  // 2. Real data on the dashboard (not skeletons): the month cards hold amounts.
  await page.waitForSelector("[data-stat-card]:has-text('รายรับเดือนนี้')", { timeout: 30_000 });
  await page.waitForFunction(() => !document.querySelector("[aria-busy=true], [data-slot=skeleton]"), null, { timeout: 30_000 });
  if (!(await page.locator("[data-stat-card]:has-text('รายรับเดือนนี้')").innerText()).includes("฿")) fail("dashboard: month income card has no amount");
  ok("dashboard: month cards rendered with amounts");
  await page.screenshot({ path: `${EVIDENCE}/dashboard-${stamp}.png` });

  // 3. Charts live on the reports page (lazy chunks — poll until at least 2 appear).
  await page.click("a[href='/reports']:visible");
  await page.waitForURL("**/reports", { timeout: 30_000 });
  await page.waitForSelector("text=คงเหลือจากรายการที่บันทึก", { timeout: 30_000 });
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
  await page.click("text=เพิ่มรายจ่าย");
  await page.fill("#expense-amount", "77");
  await page.fill("#expense-merchant", "verify drive");
  await page.click("#expense-category");
  await page.click("[role=option]:has-text('อาหาร')");
  await page.click("div[role=dialog] button[type=submit]");

  // 5. The write landed: success message + the row is visible.
  await page.waitForSelector("li[data-tone]:has-text('เพิ่มรายจ่ายเรียบร้อย')", { timeout: 10_000 });
  ok("expense form: success message shown");
  await page.waitForSelector("text=verify drive", { timeout: 10_000 });
  ok("expense table: new row visible");
  await page.screenshot({ path: `${EVIDENCE}/expenses-${stamp}.png` });

  // 6. Console stayed clean.
  if (consoleErrors.length > 0) {
    fail(`console errors: ${consoleErrors.length} — first: ${consoleErrors[0]}`);
  }
  ok("console: no errors");

  await page.close();
  browser.close();
} catch (error) {
  if (page) {
    await page.screenshot({ path: `${EVIDENCE}/failure-${stamp}.png` }).catch(() => {});
  }
  console.error("FAILED:", error.message);
} finally {
  await deleteDriveExpenses().catch((error) => console.warn(`cleanup: ${error.message}`));
  killEdge();
  await new Promise((r) => setTimeout(r, 500));
  try {
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (error) {
    console.warn(`cleanup: profile dir left behind (${error.code})`);
  }
}

// Removes the expenses this helper creates (and any an earlier run
// left behind) as the verify user, so RLS limits the delete to it.
async function deleteDriveExpenses() {
  process.loadEnvFile(new URL("../../../../.env.local", import.meta.url));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!auth.ok) throw new Error(`sign-in for cleanup failed (${auth.status})`);
  const { access_token } = await auth.json();
  const res = await fetch(`${url}/rest/v1/expenses?merchant_name=eq.verify%20drive`, {
    method: "DELETE",
    headers: { apikey, Authorization: `Bearer ${access_token}`, Prefer: "return=representation" },
  });
  if (!res.ok) throw new Error(`delete failed (${res.status})`);
  console.log(`cleanup: removed ${(await res.json()).length} "verify drive" expense(s)`);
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
