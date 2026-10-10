// Drives the /pending review queue on the verify account:
// create 3 pending expenses through the real form, see the dashboard
// notice and the nav count, then confirm, edit-to-confirmed and cancel
// them on /pending until the empty state shows. Removes its own rows.
//   node .claude/skills/verify/helpers/drive-pending.mjs [baseUrl]
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const OUT = process.env.VERIFY_EVIDENCE_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "evidence");
const BASE = process.argv[2] ?? "http://localhost:4000";
const EMAIL = "verify.bot@e2etest.local";
const USERNAME = "verify.bot";
const PASSWORD = "VerifyBot1234!";
const PREFIX = "d2 pending";
const PORT = 9404;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `d2pending-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const problems = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };
const settled = (page) => page.waitForFunction(() => !document.querySelector("[aria-busy=true], [data-slot=skeleton]"), null, { timeout: 30_000 });

async function addPending(page, merchant, amount) {
  await page.goto(`${BASE}/expenses?add=1`, { waitUntil: "networkidle" });
  await page.waitForSelector("#expense-amount");
  await page.fill("#expense-amount", amount);
  await page.fill("#expense-merchant", merchant);
  await page.click("#expense-category");
  await page.click("[role=option]:has-text('อาหาร')");
  await page.click("#expense-status");
  await page.click("[role=option]:has-text('รอตรวจสอบ')");
  await page.click("div[role=dialog] button[type=submit]");
  await page.waitForSelector(`text=${merchant}`, { timeout: 15_000 });
}

try {
  await deleteOwnRows();
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) problems.push(`${page.url()} ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => problems.push(`${page.url()} pageerror ${e.message.slice(0, 200)}`));

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", USERNAME);
  await page.fill("#login-password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 60_000 });
  await settled(page);
  assert(!(await page.getByText(/รายการรอตรวจสอบ$/).count()), "no pending notice on the dashboard while the queue is empty");

  await addPending(page, `${PREFIX} A`, "11");
  await addPending(page, `${PREFIX} B`, "22");
  await addPending(page, `${PREFIX} C`, "33");

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await settled(page);
  assert(await page.getByText("มี 3 รายการรอตรวจสอบ").isVisible(), "dashboard shows 'มี 3 รายการรอตรวจสอบ'");
  assert((await page.locator("aside a[href='/pending']").innerText()).includes("3"), "sidebar pending item carries the count 3");
  await page.screenshot({ path: join(OUT, "pending-dashboard-1440.png") });

  await page.click("text=ตรวจสอบรายการ");
  await page.waitForURL(`${BASE}/pending`);
  await settled(page);
  assert(await page.locator("main li").count() === 3, "/pending lists the 3 items");
  await page.screenshot({ path: join(OUT, "pending-list-1440.png"), fullPage: true });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, "pending-list-375.png"), fullPage: true });
  assert((await page.locator("header a[href='/pending']").innerText()).includes("3"), "mobile header inbox shows 3");
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.click(`button[aria-label='ยืนยันรายการ ${PREFIX} A']`);
  await page.waitForSelector(`li[data-sonner-toast]:has-text('ยืนยัน "${PREFIX} A" แล้ว')`);
  assert(await page.locator("main li").count() === 2, "confirming removes the item");

  await page.click(`button[aria-label='แก้ไขรายการ ${PREFIX} B']`);
  await page.waitForSelector("#expense-merchant");
  await page.fill("#expense-merchant", `${PREFIX} B edited`);
  await page.click("#expense-status");
  await page.click("[role=option]:has-text('ยืนยันแล้ว')");
  await page.click("div[role=dialog] button[type=submit]");
  await page.waitForSelector("li[data-sonner-toast]:has-text('บันทึกการแก้ไขเรียบร้อย')");
  assert(await page.locator("main li").count() === 1, "editing to confirmed removes the item");

  await page.click(`button[aria-label='ยกเลิกรายการ ${PREFIX} C']`);
  await page.click("div[role=alertdialog] button:has-text('ยกเลิกรายการ'), div[role=dialog] button:has-text('ยกเลิกรายการ')");
  await page.waitForSelector("text=ไม่มีรายการรอตรวจสอบ", { timeout: 15_000 });
  assert(true, "cancelling the last item shows the empty state");
  await page.waitForFunction(() => !document.querySelector("aside a[href='/pending'] [class*=rounded-full]"), null, { timeout: 10_000 }).catch(() => {});
  assert(!/\d/.test(await page.locator("aside a[href='/pending']").innerText()), "sidebar count disappears at zero");
  await page.screenshot({ path: join(OUT, "pending-empty-1440.png") });

  const statuses = await rowStatuses();
  assert(JSON.stringify(statuses) === JSON.stringify({ [`${PREFIX} A`]: "confirmed", [`${PREFIX} B edited`]: "confirmed", [`${PREFIX} C`]: "cancelled" }), `database rows ${JSON.stringify(statuses)}`);
  assert(problems.length === 0, `no console errors${problems.length ? `:\n  ${problems.join("\n  ")}` : ""}`);
  await browser.close();
} catch (error) {
  console.log(`FAIL ${error.message}`);
  failed = true;
} finally {
  await deleteOwnRows().catch((e) => console.warn(`cleanup: ${e.message}`));
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);

async function session() {
  process.loadEnvFile(new URL("../../../../.env.local", import.meta.url));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
  if (!auth.ok) throw new Error(`sign-in failed (${auth.status})`);
  const { access_token } = await auth.json();
  return { url, headers: { apikey, Authorization: `Bearer ${access_token}` } };
}

async function rowStatuses() {
  const { url, headers } = await session();
  const res = await fetch(`${url}/rest/v1/expenses?select=merchant_name,status&merchant_name=like.${encodeURIComponent(PREFIX)}*&order=merchant_name`, { headers });
  return Object.fromEntries((await res.json()).map((r) => [r.merchant_name, r.status]));
}

async function deleteOwnRows() {
  const { url, headers } = await session();
  const res = await fetch(`${url}/rest/v1/expenses?merchant_name=like.${encodeURIComponent(PREFIX)}*`, { method: "DELETE", headers: { ...headers, Prefer: "return=representation" } });
  if (!res.ok) throw new Error(`delete failed (${res.status})`);
  console.log(`cleanup: removed ${(await res.json()).length} "${PREFIX}" row(s)`);
}
