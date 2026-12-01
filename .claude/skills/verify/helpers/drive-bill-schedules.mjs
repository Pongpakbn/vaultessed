// /bills: weekly and yearly bills from the form, an overdue bill, paying
// it and its payment history. Everything it creates is deleted at the end.
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const BASE = process.argv[2] ?? "http://localhost:4000";
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const PORT = 9342;
const USER_ID = "10efbab2-6c4f-431b-b67c-a627506c4c3f";
const TAG = "drive-sched";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vs2-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };

const bkkToday = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.parse(`${bkkToday}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const overdueDue = daysAgo(3);

async function cleanup() {
  const { data: bills } = await db.from("recurring_bills").select("id").eq("user_id", USER_ID).like("name", `${TAG}%`);
  const ids = (bills ?? []).map((b) => b.id);
  if (ids.length) await db.from("expenses").delete().in("recurring_bill_id", ids);
  await db.from("recurring_bills").delete().eq("user_id", USER_ID).like("name", `${TAG}%`);
}

async function addBill(page, name, frequency, pick) {
  await page.click("button:has-text('เพิ่มบิลประจำ')");
  await page.fill("#bill-name", name);
  await page.fill("#bill-amount", "100");
  await page.click("#bill-frequency");
  await page.click(`[role=option]:has-text('${frequency}')`);
  await pick();
  await page.click("div[role=dialog] button[type=submit]");
  await page.waitForSelector(`text=${name}`, { timeout: 15_000 });
}

try {
  await cleanup();
  await db.from("recurring_bills").insert({
    user_id: USER_ID, name: `${TAG} overdue`, amount: 250, frequency: "monthly",
    due_day: Number(overdueDue.slice(8, 10)), category: "สาธารณูปโภค", is_active: true,
    created_at: `${daysAgo(20)}T00:00:00Z`,
  });

  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", "verify.bot");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await page.goto(`${BASE}/bills`, { waitUntil: "networkidle" });
  await page.waitForSelector(`text=${TAG} overdue`, { timeout: 30_000 });

  const row = (name) => page.locator("table tr", { hasText: name });
  assert((await row(`${TAG} overdue`).innerText()).includes("เลยกำหนด 3 วัน"), "a missed occurrence shows as overdue");

  await addBill(page, `${TAG} weekly`, "รายสัปดาห์", async () => {
    await page.click("#bill-due-day");
    await page.click("[role=option]:has-text('วันศุกร์')");
  });
  assert((await row(`${TAG} weekly`).innerText()).includes("ทุกวันศุกร์"), "weekly bill created from the form, labelled by weekday");

  await addBill(page, `${TAG} yearly`, "รายปี", async () => {
    await page.click("#bill-due-month");
    await page.click("[role=option]:has-text('กุมภาพันธ์')");
    await page.click("#bill-due-day");
    await page.getByRole("option", { name: "29", exact: true }).click();
  });
  assert((await row(`${TAG} yearly`).innerText()).includes("ทุกปี วันที่ 29 กุมภาพันธ์"), "yearly bill created from the form");
  const { data: stored } = await db.from("recurring_bills").select("name, frequency, due_day, due_month").eq("user_id", USER_ID).in("name", [`${TAG} weekly`, `${TAG} yearly`]).order("name");
  assert(JSON.stringify(stored) === JSON.stringify([
    { name: `${TAG} weekly`, frequency: "weekly", due_day: 5, due_month: null },
    { name: `${TAG} yearly`, frequency: "yearly", due_day: 29, due_month: 2 },
  ]), `stored schedules ${JSON.stringify(stored)}`);
  await page.screenshot({ path: `${EVIDENCE}/bill-schedules.png` });

  await row(`${TAG} overdue`).locator("button:has-text('บันทึกจ่าย')").click();
  await page.click("button:has-text('บันทึกว่าจ่ายแล้ว')");
  await page.waitForSelector(`li[data-tone]:has-text('บันทึกจ่าย "${TAG} overdue" แล้ว')`, { timeout: 15_000 });
  assert(!(await row(`${TAG} overdue`).innerText()).includes("เลยกำหนด"), "paying the overdue occurrence clears the overdue label");

  await row(`${TAG} overdue`).locator("button[aria-label^='ตัวเลือกของบิล']").click();
  await page.getByRole("menuitem", { name: "ประวัติการจ่าย" }).click();
  await page.waitForSelector("div[role=dialog] li", { timeout: 15_000 });
  const history = await page.locator("div[role=dialog]").innerText();
  assert(history.includes("฿250.00") && history.includes("เว็บ"), `history lists the payment (${history.replace(/\s+/g, " ").slice(0, 160)})`);
  await page.screenshot({ path: `${EVIDENCE}/bill-history.png` });

  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
  browser.close();
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  await cleanup();
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
