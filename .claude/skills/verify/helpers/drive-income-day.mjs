// /settings/finance: a monthly payday or one date, the next-payday hint, and with --save storing it (restored afterwards).
//   node .claude/skills/verify/helpers/drive-income-day.mjs [baseUrl] [--save]
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { api, BASE, signIn } from "./session.mjs";

const PORT = 9341;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const SAVE = process.argv.includes("--save");
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vi-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };
let page;
let original = null;
const fields = ({ currentBalance, balanceAsOf, safetyBuffer, plannedSavings, incomeDay, nextIncomeDate, nextIncomeAmount }) => ({ currentBalance, balanceAsOf, safetyBuffer, plannedSavings, incomeDay, nextIncomeDate, nextIncomeAmount });
// The next 5th of a month, Bangkok time, as the hint writes it.
const today = new Date(Date.now() + 7 * 3600_000);
const next = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + (today.getUTCDate() >= 5 ? 1 : 0), 5));
const NEXT = `Next on 5 ${next.toLocaleString("en", { month: "short", timeZone: "UTC" })}`;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1280, height: 1800 });
  await signIn(page);
  original = await api(page, "GET", "/settings");
  if (!original) original = await api(page, "PUT", "/settings", { currentBalance: 1000, balanceAsOf: new Date().toISOString(), safetyBuffer: 0, plannedSavings: 0 }); // a new account has none yet
  await page.goto(`${BASE}/settings/finance`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#current-balance")?.value !== "", null, { timeout: 30_000 });
  await page.click("[data-slot=segmented-control-item]:has-text('All months')");
  await page.click("#income-day");
  await page.getByRole("option", { name: "5", exact: true }).click();
  await page.fill("#next-income-amount", "20000");
  const hint = await page.locator("#income-day-hint").innerText();
  assert(hint.includes(NEXT), `payday 5: the hint says "${NEXT}" (${hint.slice(0, 40)})`);
  await page.click("[data-slot=segmented-control-item]:has-text('Enter a day')");
  assert((await page.locator("#next-income-date").count()) === 1 && (await page.locator("#income-day").count()) === 0, "switching to one-off shows the date field instead");
  await page.click("[data-slot=segmented-control-item]:has-text('All months')");
  await page.screenshot({ path: `${EVIDENCE}/income-day-form.png` });
  if (SAVE) {
    await page.locator("form button[type=submit]", { hasText: /^\s*Save\s*$/ }).click();
    await page.waitForSelector("li[data-tone]:has-text('Finances saved')", { timeout: 15_000 });
    const saved = await api(page, "GET", "/settings");
    assert(saved.incomeDay === 5 && saved.nextIncomeDate === null && saved.nextIncomeAmount === 20000, `stored payday 5, no fixed date (${JSON.stringify(fields(saved))})`);
  }
  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  if (SAVE && original) await api(page, "PUT", "/settings", fields(original)).catch((e) => { console.error(`FAIL restore: ${e.message}`); failed = true; });
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
