// /expenses month scope: default month, switching months, pending
// across months, show-more, and the form's source/length changes.
// Seeds rows for the verify account with the service key and deletes
// them again, also on failure.
import { execSync, spawn } from "node:child_process";
import { accessSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";

process.loadEnvFile(".env.local");
const BASE = "http://localhost:4000";
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const EDGE_PORT = 9334;
const USERNAME = "verify.bot";
const PASSWORD = "VerifyBot1234!";
const USER_ID = "10efbab2-6c4f-431b-b67c-a627506c4c3f";
const TAG = "month-drive";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
mkdirSync(EVIDENCE, { recursive: true });

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const bkk = new Date(Date.now() + 7 * 3600_000);
const monthAgo = (n) => {
  const d = new Date(Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth() - n, 1));
  return { prefix: d.toISOString().slice(0, 8), label: TH_MONTHS[d.getUTCMonth()] };
};
const [THIS, PREV, PREV2] = [0, 1, 2].map(monthAgo);

const row = (date, merchant, status = "confirmed") => ({
  user_id: USER_ID, amount: 10, merchant_name: merchant, expense_date: date,
  category: "อาหาร", source: "web", status, note: TAG,
});
const seed = [
  row(`${PREV.prefix}12`, "prev confirmed"),
  row(`${PREV.prefix}13`, "prev pending", "pending"),
  ...Array.from({ length: 55 }, (_, i) => row(`${PREV2.prefix}${String((i % 28) + 1).padStart(2, "0")}`, `older ${i}`)),
];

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
  await page.click("[aria-label='เลือกเดือน']");
  await page.click(`[role=option]:has-text('${label}')`);
}
const rowCount = () => page.locator("table tbody tr").count();
const summary = () => page.locator("text=/พบ \\d+ รายการ/").first().innerText();

try {
  await db.from("expenses").delete().eq("user_id", USER_ID).eq("note", TAG);
  const { error } = await db.from("expenses").insert(seed);
  if (error) throw new Error(`seed: ${error.message}`);

  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(`http://127.0.0.1:${EDGE_PORT}/json/version`)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${EDGE_PORT}`);
  page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) consoleErrors.push(m.text().slice(0, 200)); });
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", USERNAME);
  await page.fill("#login-password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await page.goto(`${BASE}/expenses`);
  await page.waitForSelector("text=/พบ \\d+ รายการ/", { timeout: 30_000 });

  assert((await page.locator("[aria-label='เลือกเดือน']").innerText()).includes(THIS.label), `defaults to the current month (${THIS.label})`);
  assert((await page.locator("text=prev confirmed").count()) === 0, "last month's rows are not loaded");

  await pickMonth(PREV.label);
  await page.waitForSelector("text=prev confirmed", { timeout: 15_000 });
  assert(true, `switching to ${PREV.label} shows its rows`);
  await page.screenshot({ path: `${EVIDENCE}/month-prev.png` });

  await pickMonth(PREV2.label);
  await page.waitForSelector("text=older 27", { timeout: 15_000 });
  assert((await summary()).includes("พบ 55 รายการ"), `${PREV2.label} summary counts all 55 rows`);
  assert((await rowCount()) === 50, "only 50 rows rendered before show-more");
  await page.click("text=/แสดงเพิ่ม \\(5 รายการ\\)/");
  assert((await rowCount()) === 55, "show-more renders the remaining 5");

  await page.click("[aria-label='กรองตามสถานะ']");
  await page.click("[role=option]:has-text('รอตรวจสอบ')");
  await page.waitForSelector("text=prev pending", { timeout: 15_000 });
  assert((await page.locator("[aria-label='เลือกเดือน']").innerText()).includes("ทุกเดือน"), "pending filter lists every month");
  await page.screenshot({ path: `${EVIDENCE}/month-pending.png` });

  await page.click("text=เพิ่มรายจ่าย");
  await page.waitForSelector("#expense-merchant");
  assert((await page.locator("#expense-source").count()) === 0, "form has no source picker");
  assert((await page.getAttribute("#expense-merchant", "maxlength")) === "100", "merchant capped at 100");
  assert((await page.getAttribute("#expense-note", "maxlength")) === "200", "note capped at 200");
  await page.screenshot({ path: `${EVIDENCE}/month-form.png` });

  assert(consoleErrors.length === 0, `console: ${consoleErrors.length} errors ${consoleErrors[0] ?? ""}`);
  await page.close();
  browser.close();
} catch (error) {
  if (page) await page.screenshot({ path: `${EVIDENCE}/month-failure.png` }).catch(() => {});
  console.error("FAILED:", error.message);
  failed = true;
} finally {
  await db.from("expenses").delete().eq("user_id", USER_ID).eq("note", TAG);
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
