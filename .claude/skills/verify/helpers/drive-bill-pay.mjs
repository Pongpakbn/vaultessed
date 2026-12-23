// /bills: paying a bill records one web expense and moves the due date on. Uses a bill of its own and removes it.
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { api, BASE, signIn } from "./session.mjs";

const PORT = 9340;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vb2-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };
const NAME = "drive-pay";
let page;

async function cleanup() {
  if (!page) return;
  const own = (await api(page, "GET", "/bills")).filter((bill) => bill.name === NAME);
  for (const bill of own) {
    for (const payment of await api(page, "GET", `/bills/${bill.id}/payments`)) await api(page, "DELETE", `/expenses/${payment.expenseId}`);
    await api(page, "DELETE", `/bills/${bill.id}`);
  }
}

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  await cleanup();
  const bill = await api(page, "POST", "/bills", { name: NAME, amount: 99, frequency: "monthly", dueDay: 15, category: "อื่น ๆ", isActive: true });
  await page.goto(`${BASE}/bills`, { waitUntil: "networkidle" });
  const pay = page.locator(`table [aria-label^="Mark ${NAME} "]`).first();
  await pay.waitFor({ timeout: 30_000 });
  const before = await pay.getAttribute("aria-label");
  await pay.click();
  await page.locator("div[role=dialog] [data-slot=segmented-control-item]", { hasText: "New expense" }).click();
  await page.click("div[role=dialog] button[type=submit]");
  await page.waitForSelector(`li[data-tone]:has-text('Marked as paid')`, { timeout: 15_000 });
  const after = await page.locator(`table [aria-label^="Mark ${NAME} "]`).first().getAttribute("aria-label");
  assert(before !== after, `next due date moves on in place (${before} → ${after})`);
  const paid = await api(page, "GET", `/bills/${bill.id}/payments`);
  assert(paid.length === 1 && paid[0].source === "web" && paid[0].amount === 99, `one web expense recorded (${JSON.stringify(paid)})`);
  await page.screenshot({ path: `${EVIDENCE}/bill-pay-web.png` });
  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  await cleanup().catch((e) => { console.error(`FAIL cleanup: ${e.message}`); failed = true; });
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
