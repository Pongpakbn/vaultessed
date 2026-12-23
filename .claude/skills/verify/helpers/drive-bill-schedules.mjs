// /bills: weekly and yearly bills from the form, paying one and
// its payment history. Everything it creates is deleted at the end.
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { api, BASE, signIn } from "./session.mjs";

const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const PORT = 9342;
const TAG = "drive-sched";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vs2-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };

let page;

async function cleanup() {
  if (!page) return;
  const own = (await api(page, "GET", "/bills")).filter((bill) => bill.name.startsWith(TAG));
  for (const bill of own) {
    for (const payment of await api(page, "GET", `/bills/${bill.id}/payments`)) await api(page, "DELETE", `/expenses/${payment.expenseId}`);
    await api(page, "DELETE", `/bills/${bill.id}`);
  }
}

async function addBill(page, name, frequency, pick) {
  await page.click("button:has-text('Add recurring bill')");
  await page.fill("#bill-name", name);
  await page.fill("#bill-amount", "100");
  await page.click("#bill-frequency");
  await page.click(`[role=option]:has-text('${frequency}')`);
  await pick();
  await page.click("div[role=dialog] button[type=submit]");
  await page.waitForSelector(`text=${name}`, { timeout: 15_000 });
}

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1440, height: 1200 });
  await signIn(page);
  await cleanup();
  await page.goto(`${BASE}/bills`, { waitUntil: "networkidle" });
  const row = (name) => page.locator("table tr", { hasText: name });
  await addBill(page, `${TAG} weekly`, "Weekly", async () => {
    await page.click("#bill-due-day");
    await page.click("[role=option]:has-text('Friday')");
  });
  assert((await row(`${TAG} weekly`).innerText()).includes("Every Friday"), "weekly bill created from the form, labelled by weekday");

  await addBill(page, `${TAG} yearly`, "Yearly", async () => {
    await page.click("#bill-due-month");
    await page.click("[role=option]:has-text('February')");
    await page.click("#bill-due-day");
    await page.getByRole("option", { name: "29", exact: true }).click();
  });
  assert((await row(`${TAG} yearly`).innerText()).includes("Every year on 29 February"), "yearly bill created from the form");
  const stored = (await api(page, "GET", "/bills")).filter((bill) => bill.name.startsWith(TAG)).sort((x, y) => x.name.localeCompare(y.name))
    .map(({ name, frequency, dueDay, dueMonth }) => ({ name, frequency, dueDay, dueMonth }));
  assert(JSON.stringify(stored) === JSON.stringify([
    { name: `${TAG} weekly`, frequency: "weekly", dueDay: 5, dueMonth: null },
    { name: `${TAG} yearly`, frequency: "yearly", dueDay: 29, dueMonth: 2 },
  ]), `stored schedules ${JSON.stringify(stored)}`);
  await page.screenshot({ path: `${EVIDENCE}/bill-schedules.png` });

  await row(`${TAG} weekly`).locator("button[aria-label^='Mark ']").click();
  await page.locator("div[role=dialog] [data-slot=segmented-control-item]", { hasText: "New expense" }).click();
  await page.click("div[role=dialog] button[type=submit]");
  await page.waitForSelector(`li[data-tone]:has-text('Marked as paid')`, { timeout: 15_000 });

  await row(`${TAG} weekly`).locator("button[aria-label^='Options for']").click();
  await page.getByRole("menuitem", { name: "Payment history" }).click();
  await page.waitForSelector("div[role=dialog] li", { timeout: 15_000 });
  const history = await page.locator("div[role=dialog]").innerText();
  assert(history.includes("฿100.00") && history.includes("Web"), `history lists the payment (${history.replace(/\s+/g, " ").slice(0, 160)})`);
  await page.screenshot({ path: `${EVIDENCE}/bill-history.png` });

  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  await cleanup().catch((e) => { console.error(`FAIL cleanup: ${e.message}`); failed = true; });
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
