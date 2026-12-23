// /expenses month scope: default month, switching months, paging, and the form's length limits. Adds its rows through
// the app's API as the signed-in user and deletes them again, also on failure.
import { execSync, spawn } from "node:child_process";
import { accessSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { api, BASE, signIn } from "./session.mjs";
import { fileURLToPath } from "node:url";

const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const EDGE_PORT = 9334;
const TAG = "month-drive";

mkdirSync(EVIDENCE, { recursive: true });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const bkk = new Date(Date.now() + 7 * 3600_000);
const monthAgo = (n) => {
  const d = new Date(Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth() - n, 1));
  return { prefix: d.toISOString().slice(0, 8), label: MONTHS[d.getUTCMonth()] };
};
const [THIS, PREV, PREV2] = [0, 1, 2].map(monthAgo);

const row = (date, merchantName) => ({ amount: 10, merchantName, expenseDate: date, category: "อาหาร", paymentMethod: "เงินสด", source: "web", status: "confirmed", note: TAG });
const seed = [
  row(`${PREV.prefix}12`, "prev confirmed"),
  ...Array.from({ length: 55 }, (_, i) => row(`${PREV2.prefix}${String((i % 20) + 1).padStart(2, "0")}`, `older ${i}`)),
];

async function removeOwnRows() {
  if (!page) return;
  for (const own of (await api(page, "GET", "/expenses?scope=all")).filter((e) => e.note === TAG)) await api(page, "DELETE", `/expenses/${own.id}`);
}

const profileDir = join(tmpdir(), `verify-edge-month-${Date.now()}`);
const edgePath = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"]
  .find((p) => { try { accessSync(p); return true; } catch { return false; } });
const edge = spawn(edgePath, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${EDGE_PORT}`, `--user-data-dir=${profileDir}`, "--no-first-run", "about:blank"], { stdio: "ignore" });

let failed = false;
const ok = (m) => console.log(`PASS ${m}`);
const assert = (cond, m) => { if (!cond) { console.error(`FAIL ${m}`); failed = true; throw new Error(m); } ok(m); };
const consoleErrors = [];
let page;

async function pickMonth(label) {
  await page.click("[role=combobox][aria-label='Month']");
  await page.click(`[role=option]:has-text('${label}')`);
}
const rowCount = () => page.locator("table tbody tr").count();
const summary = () => page.locator("text=/\\d+ entries/").first().innerText();

try {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(`http://127.0.0.1:${EDGE_PORT}/json/version`)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${EDGE_PORT}`);
  page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) consoleErrors.push(m.text().slice(0, 200)); });
  await page.setViewportSize({ width: 1440, height: 900 });

  await signIn(page);
  await removeOwnRows();
  for (const item of seed) await api(page, "POST", "/expenses", item);
  await page.goto(`${BASE}/expenses`);
  await page.waitForSelector("text=/\\d+ entries/", { timeout: 30_000 });

  assert((await page.locator("[role=combobox][aria-label='Month']").innerText()).includes(THIS.label), `defaults to the current month (${THIS.label})`);
  assert((await page.locator("text=prev confirmed").count()) === 0, "last month's rows are not loaded");

  await pickMonth(PREV.label);
  await page.waitForSelector("text=prev confirmed", { timeout: 15_000 });
  assert(true, `switching to ${PREV.label} shows its rows`);
  await page.screenshot({ path: `${EVIDENCE}/month-prev.png` });

  await pickMonth(PREV2.label);
  await page.waitForSelector("text=older 39", { timeout: 15_000 });
  assert((await summary()).includes("55 entries"), `${PREV2.label} summary counts all 55 rows`);
  assert((await rowCount()) === 10, "the first page has 10 of them");
  await page.getByRole("button", { name: "Next page" }).click();
  await page.waitForSelector("text=/Showing 11.20 of 55/", { timeout: 15_000 });
  assert((await page.locator("table >> text=older 39").count()) === 0, "the next page shows the following 10");

  await page.click("button:has-text('Add cash entry'):visible");
  await page.waitForSelector("#expense-merchant");
  assert((await page.locator("#expense-source").count()) === 0, "form has no source picker");
  assert((await page.getAttribute("#expense-merchant", "maxlength")) === "100", "merchant capped at 100");
  await page.locator("div[role=dialog] button[aria-expanded=false]:not([role=combobox])").last().click(); // the optional fields are folded
  assert((await page.getAttribute("#expense-note", "maxlength")) === "200", "note capped at 200");
  await page.screenshot({ path: `${EVIDENCE}/month-form.png` });

  assert(consoleErrors.length === 0, `console: ${consoleErrors.length} errors ${consoleErrors[0] ?? ""}`);
} catch (error) {
  if (page) await page.screenshot({ path: `${EVIDENCE}/month-failure.png` }).catch(() => {});
  console.error("FAILED:", error.message);
  failed = true;
} finally {
  await removeOwnRows().catch((e) => { console.error(`FAIL cleanup: ${e.message}`); failed = true; });
  edge.kill();
  for (const line of execSync("netstat -ano -p tcp").toString().split("\n")) {
    if (line.includes(`127.0.0.1:${EDGE_PORT} `) && line.includes("LISTENING")) {
      try { execSync(`taskkill /PID ${line.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
    }
  }
  await new Promise((r) => setTimeout(r, 1500));
  try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(failed ? 1 : 0);
