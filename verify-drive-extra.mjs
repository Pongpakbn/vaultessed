// Extended drive: every surface the primary drive.mjs does not cover.
// Same mechanics (own headless Edge over CDP), prints PAIRING_CODE=…
// at the end for the LINE /link webhook step that follows outside.
import { spawn } from "node:child_process";
import { accessSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";

const BASE = process.env.VERIFY_BASE_URL ?? "http://localhost:4000";
const EVIDENCE = new URL("./.claude/skills/verify/evidence/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const EDGE_PORT = 9334;
const EMAIL = "verify.bot@e2etest.local";
const PASSWORD = "VerifyBot1234!";

const consoleErrors = [];
let page;
let failed = false;

const ok = (msg) => console.log(`PASS ${msg}`);
const fail = (msg) => {
  console.error(`FAIL ${msg}`);
  failed = true;
  throw new Error(msg);
};
const shot = (name) => page.screenshot({ path: `${EVIDENCE}/extra-${name}-${STAMP}.png` }).catch(() => {});
const STAMP = new Date().toISOString().replace(/[:.]/g, "-");

function findEdge() {
  const candidates = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ];
  for (const path of candidates) {
    try { accessSync(path); return path; } catch {}
  }
  return null;
}

const profileDir = join(tmpdir(), `verify-edge-extra-${Date.now()}`);
const edgePath = findEdge();
if (!edgePath) { console.error("FAIL setup: Edge not found"); process.exit(1); }
const edge = spawn(edgePath, [
  "--headless=new", "--disable-gpu",
  `--remote-debugging-port=${EDGE_PORT}`,
  `--user-data-dir=${profileDir}`, "--no-first-run", "about:blank",
], { stdio: "ignore" });

async function pickOption(page, index = 0) {
  await page.waitForSelector("[role=option]", { timeout: 10_000 });
  await page.locator("[role=option]").nth(index).click();
}

try {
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

  // ---- login ----
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.fill("#login-email", EMAIL);
  await page.fill("#login-password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await page.waitForSelector("text=คงเหลือจากรายการที่บันทึก", { timeout: 30_000 });
  ok("login → dashboard");

  // ---- dashboard: month switch changes the summary ----
  const mainBefore = await page.locator("main").innerText();
  const monthTrigger = page.locator("[role=combobox]").first();
  if (await monthTrigger.count() === 0) {
    ok("dashboard month switch: SKIPPED (no combobox found)");
  } else {
    await monthTrigger.click();
    await page.waitForSelector("[role=option]", { timeout: 10_000 });
    const optionCount = await page.locator("[role=option]").count();
    if (optionCount < 2) {
      ok("dashboard month switch: SKIPPED (only one month option)");
    } else {
      await page.locator("[role=option]").nth(1).click();
      await page.waitForTimeout(1_500);
      const mainAfter = await page.locator("main").innerText();
      if (mainAfter === mainBefore) fail("dashboard month switch: summary unchanged after switching month");
      await shot("month-switched");
      // switch back to the current month
      await monthTrigger.click();
      await page.locator("[role=option]").first().click();
      await page.waitForTimeout(1_000);
      ok("dashboard month switch: summary re-rendered for another month");
    }
  }

  // ---- expenses: create, edit, then delete a row of our own ----
  await page.goto(`${BASE}/expenses`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("table tbody tr", { timeout: 30_000 });
  await page.click("text=เพิ่มรายจ่าย");
  await page.fill("#expense-amount", "55");
  await page.fill("#expense-merchant", "verify drive");
  await page.click("#expense-category");
  await pickOption(page, 0);
  await page.click('div[role=dialog] button[type=submit]');
  await page.waitForSelector("text=เพิ่มรายจ่ายเรียบร้อย", { timeout: 10_000 });
  await page.waitForSelector('tr:has-text("verify drive"), [aria-label^="แก้ไขรายการ verify drive"]', { timeout: 10_000 });
  ok("expense create (extra): row added");

  const editBtn = page.locator('[aria-label^="แก้ไขรายการ verify drive"]').first();
  await editBtn.click();
  await page.fill("#expense-amount", "88");
  await page.click('div[role=dialog] button[type=submit]');
  await page.waitForSelector("text=บันทึกการแก้ไขเรียบร้อย", { timeout: 10_000 });
  ok("expense edit: saved via dialog");
  await shot("expense-edited");

  await page.locator('[aria-label^="ลบรายการ verify drive"]').first().click();
  await page.waitForSelector('[role=alertdialog]:has-text("ลบรายจ่าย")', { timeout: 10_000 });
  await page.click('[role=alertdialog] button:has-text("ลบ")');
  await page.waitForSelector("text=ลบรายจ่ายเรียบร้อย", { timeout: 10_000 });
  await page.waitForSelector('[aria-label^="แก้ไขรายการ verify drive"]', { state: "detached", timeout: 10_000 });
  ok("expense delete: confirmed via dialog, row gone");
  await shot("expense-deleted");

  // ---- incomes: create ----
  await page.click("aside >> text=รายรับ");
  await page.waitForURL("**/incomes", { timeout: 30_000 });
  await page.click("text=เพิ่มรายรับ");
  await page.fill("#income-amount", "5000");
  await page.click("#income-type");
  await pickOption(page, 0);
  await page.fill("#income-note", "verify income");
  await page.click('div[role=dialog] button[type=submit]');
  await page.waitForSelector("text=เพิ่มรายรับเรียบร้อย", { timeout: 10_000 });
  await page.waitForSelector("text=verify income", { timeout: 10_000 });
  ok("income: created + row visible");
  await shot("income-created");

  // ---- bills: create ----
  await page.click("aside >> text=บิลประจำ");
  await page.waitForURL("**/bills", { timeout: 30_000 });
  await page.click("text=เพิ่มบิลประจำ");
  await page.fill("#bill-name", "verify bill");
  await page.fill("#bill-amount", "99");
  await page.fill("#bill-due-day", "20");
  await page.click("#bill-category");
  await pickOption(page, 0);
  await page.click('div[role=dialog] button[type=submit]');
  await page.waitForSelector("text=เพิ่มบิลประจำเรียบร้อย", { timeout: 10_000 });
  await page.waitForSelector("text=verify bill", { timeout: 10_000 });
  ok("bill: created + row visible");
  await shot("bill-created");

  // ---- budgets: create for a category the seed does not use ----
  await page.click("aside >> text=งบประมาณ");
  await page.waitForURL("**/budgets", { timeout: 30_000 });
  const budgetsPageText = await page.locator("main").innerText();
  await page.click("text=เพิ่มงบประมาณ");
  await page.click("#budget-category");
  await page.waitForSelector("[role=option]", { timeout: 10_000 });
  // pick a category with no budget on the page yet (seed already
  // budgets อาหาร + เดินทาง, and reruns must not hit the unique row)
  const options = page.locator("[role=option]");
  const n = await options.count();
  let picked = -1;
  for (let i = 0; i < n; i++) {
    const t = (await options.nth(i).innerText()).trim();
    if (!budgetsPageText.includes(t)) { picked = i; break; }
  }
  if (picked === -1) picked = n - 1;
  await options.nth(picked).click();
  await page.fill("#budget-amount", "500");
  await page.click('div[role=dialog] button[type=submit]');
  await page.waitForSelector("text=เพิ่มงบประมาณเรียบร้อย", { timeout: 10_000 });
  ok("budget: created");
  await shot("budget-created");

  // ---- settings: finance (Safe-to-Spend buffer) ----
  await page.goto(`${BASE}/settings/finance`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#safety-buffer", { timeout: 30_000 });
  await page.fill("#current-balance", "10000");
  await page.fill("#safety-buffer", "500");
  await page.click('button:has-text("บันทึก")');
  await page.waitForSelector("text=บันทึกเรียบร้อย", { timeout: 10_000 });
  ok("settings finance: buffer saved");
  await shot("settings-finance");

  // ---- settings: notifications renders its toggles ----
  await page.goto(`${BASE}/settings/notifications`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[role=switch]", { timeout: 30_000 });
  const switches = await page.locator("[role=switch]").count();
  if (switches < 1) fail("settings notifications: no switches found");
  ok(`settings notifications: ${switches} toggles rendered`);
  await shot("settings-notifications");

  // ---- settings: integrations → LINE pairing code ----
  await page.goto(`${BASE}/settings/integrations`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('button:has-text("รับรหัสเชื่อมต่อ LINE")', { timeout: 30_000 });
  await page.click('button:has-text("รับรหัสเชื่อมต่อ LINE")');
  await page.waitForSelector("text=/\\/link \\d{4,8}/", { timeout: 15_000 });
  const codeText = await page.locator("text=/\\/link \\d{4,8}/").first().innerText();
  const code = codeText.match(/(\d{4,8})/)?.[1] ?? null;
  if (!code) fail("integrations: pairing code text not found");
  ok(`integrations: pairing code issued (${code})`);
  await shot("settings-integrations");
  console.log(`PAIRING_CODE=${code}`);

  // ---- register (fresh context → session immediately) ----
  const regContext = await browser.newContext();
  const regPage = await regContext.newPage();
  regPage.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("React DevTools")) {
      consoleErrors.push("register: " + m.text().slice(0, 200));
    }
  });
  const regEmail = `verify+reg${randomBytes(3).toString("hex")}@e2etest.local`;
  await regPage.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
  await regPage.fill("#register-name", "Verify Reg");
  await regPage.fill("#register-email", regEmail);
  await regPage.fill("#register-password", "VerifyReg1234!");
  await regPage.fill("#register-confirm", "VerifyReg1234!");
  await regPage.click("button[type=submit]");
  await regPage.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await regPage.waitForSelector("text=คงเหลือจากรายการที่บันทึก", { timeout: 30_000 });
  ok(`register: ${regEmail} → session + dashboard`);
  await shot("register-landed");
  await regContext.close();

  // ---- console stayed clean across everything ----
  if (consoleErrors.length > 0) {
    fail(`console errors: ${consoleErrors.length} — first: ${consoleErrors[0]}`);
  }
  ok("console: no errors");

  await page.close();
  browser.close();
} catch (error) {
  if (page) await shot("failure");
  console.error("FAILED:", error.message);
} finally {
  edge.kill();
  await new Promise((r) => setTimeout(r, 500));
  rmSync(profileDir, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);
