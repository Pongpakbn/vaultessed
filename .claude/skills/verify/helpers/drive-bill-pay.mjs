import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const PORT = 9340;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const USER_ID = "10efbab2-6c4f-431b-b67c-a627506c4c3f";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vb2-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };
const { data: bills } = await db.from("recurring_bills").select("id, name, last_paid_due_date").eq("user_id", USER_ID).eq("is_active", true).order("name").limit(1);
const bill = bills[0];
const billPayIds = async () => (await db.from("expenses").select("id").eq("user_id", USER_ID).like("note", "จ่ายบิลประจำ%")).data.map((r) => r.id);
const existing = new Set(await billPayIds());
const newIds = async () => (await billPayIds()).filter((id) => !existing.has(id));
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const page = await browser.contexts()[0].newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("http://localhost:4000/login", { waitUntil: "networkidle" });
  await page.fill("#login-username", "verify.bot");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL("http://localhost:4000/", { timeout: 30_000 });
  await page.goto("http://localhost:4000/bills", { waitUntil: "networkidle" });
  const pay = page.locator(`table [aria-label^="บันทึกจ่ายบิล ${bill.name} "]`).first();
  await pay.waitFor({ timeout: 30_000 });
  const before = await pay.getAttribute("aria-label");
  await pay.click();
  await page.click("button:has-text('บันทึกว่าจ่ายแล้ว')");
  await page.waitForSelector(`li[data-sonner-toast]:has-text('บันทึกจ่าย "${bill.name}" แล้ว')`, { timeout: 15_000 });
  const after = await page.locator(`table [aria-label^="บันทึกจ่ายบิล ${bill.name} "]`).first().getAttribute("aria-label");
  assert(before !== after, `next due date moves on in place (${before} → ${after})`);
  const { data: paid } = await db.from("expenses").select("id, source, note").in("id", await newIds());
  assert(paid.length === 1 && paid[0].source === "web", `one web expense recorded (${paid.map((p) => p.note).join(", ")})`);
  await page.screenshot({ path: `${EVIDENCE}/bill-pay-web.png` });
  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
  browser.close();
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  const created = await newIds();
  if (created.length) await db.from("expenses").delete().in("id", created);
  await db.from("recurring_bills").update({ last_paid_due_date: bill.last_paid_due_date }).eq("id", bill.id);
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
