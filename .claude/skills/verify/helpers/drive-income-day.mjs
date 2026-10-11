import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const PORT = 9341;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const SAVE = process.argv.includes("--save");
const BASE = process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "http://localhost:4000";
const USER_ID = "10efbab2-6c4f-431b-b67c-a627506c4c3f";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vi-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };
const { data: original } = await db.from("financial_settings").select("*").eq("user_id", USER_ID).single();
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1280, height: 1800 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", "verify.bot");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await page.goto(`${BASE}/settings/finance`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#current-balance")?.value !== "", null, { timeout: 30_000 });
  await page.click("button[aria-pressed]:has-text('ทุกเดือน')");
  await page.click("#income-day");
  await page.getByRole("option", { name: "5", exact: true }).click();
  await page.fill("#next-income-amount", "20000");
  const hint = await page.locator("#income-day-hint").innerText();
  assert(hint.includes("ครั้งถัดไป 05/11/2569") || hint.includes("ครั้งถัดไป 5 พ.ย."), `payday 5 already passed in Oct → next is 5 Nov (${hint})`);
  const expected = await page.locator("span", { hasText: /^รายรับที่คาดว่าจะเข้า$/ }).locator("xpath=..").innerText();
  assert(expected.includes("20,000"), `preview counts the expected 20,000 (${expected.replace(/\s+/g, " ")})`);
  await page.click("button[aria-pressed]:has-text('ระบุวันที่')");
  assert((await page.locator("#next-income-date").count()) === 1 && (await page.locator("#income-day").count()) === 0, "switching to one-off shows the date field instead");
  await page.click("button[aria-pressed]:has-text('ทุกเดือน')");
  await page.screenshot({ path: `${EVIDENCE}/income-day-form.png` });
  if (SAVE) {
    await page.click("form button[type=submit]");
    await page.waitForSelector("li[data-sonner-toast]:has-text('บันทึกข้อมูลการเงินเรียบร้อย')", { timeout: 15_000 });
    const { data: saved } = await db.from("financial_settings").select("income_day, next_income_date, next_income_amount").eq("user_id", USER_ID).single();
    assert(saved.income_day === 5 && saved.next_income_date === null && Number(saved.next_income_amount) === 20000, `stored income_day 5, no fixed date (${JSON.stringify(saved)})`);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const head = await page.locator("text=ใช้ได้อย่างปลอดภัยก่อนรายรับครั้งถัดไป").innerText({ timeout: 30_000 });
    assert(/\(.*2569\)/.test(head), `dashboard card names the payday (${head})`);
    await page.screenshot({ path: `${EVIDENCE}/income-day-dashboard.png` });
  }
  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
  browser.close();
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  if (SAVE) {
    const columns = ["current_balance", "balance_as_of", "safety_buffer", "planned_savings", "income_day", "next_income_date", "next_income_amount"];
    const restore = Object.fromEntries(columns.map((c) => [c, original[c]]));
    await db.from("financial_settings").update(restore).eq("user_id", USER_ID);
  }
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
