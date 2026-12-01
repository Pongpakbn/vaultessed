// Action results are toasts: a wrong login (error) and an expense
// added then deleted as the verify user (success), at 1440 and 375 in
// light and dark. Asserts placement, token styling, the live region,
// the Thai close button, a failed delete toasting above its open
// confirm dialog, reduced motion, the profile, notification and
// Discord-callback toasts, and zero CSP violations. Removes every
// expense it adds; the notification switch is toggled back.
//   node .claude/skills/verify/helpers/drive-toasts.mjs [baseUrl]
import { execSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

process.loadEnvFile(".env.local");
const BASE = process.argv[2] ?? "http://localhost:4000";
const PORT = 9350;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const EMAIL = "verify.bot@e2etest.local";
const USERNAME = "verify.bot";
const PASSWORD = "VerifyBot1234!";
const MERCHANT = "toast check";
const TOAST = "li[data-tone]";
mkdirSync(EVIDENCE, { recursive: true });

let failed = false;
const problems = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };

const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vt-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });

async function connect() {
  for (let i = 0; i < 40; i++) {
    try { return await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error("Edge CDP endpoint never answered");
}

async function newPage(context) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on("console", (m) => {
    const text = m.text();
    if (m.type() === "error" && !text.includes("React DevTools") && !text.includes("net::ERR_FAILED")) problems.push(`console: ${text.slice(0, 200)}`);
    if (text.includes("Content Security Policy")) problems.push(`csp: ${text.slice(0, 200)}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 200)}`));
  return page;
}

async function setTheme(context, theme) {
  await context.addCookies([{ name: "theme", value: theme, url: BASE }]);
}

/** Reads what the toast with `text` looks like and where it sits. */
async function inspectToast(page, kind, text) {
  const toast = page.locator(`${TOAST}[data-type=${kind}]`, { hasText: text });
  await toast.waitFor({ timeout: 30_000 });
  await page.waitForFunction((el) => el.getAttribute("data-mounted") === "true", await toast.elementHandle());
  await page.waitForTimeout(450);
  return toast.evaluate((li) => {
    const probe = document.createElement("div");
    probe.style.background = "var(--popover)";
    document.body.append(probe);
    const popover = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const style = getComputedStyle(li);
    const r = li.getBoundingClientRect();
    const section = li.closest("section");
    const close = li.querySelector("[data-close-button]");
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const nav = document.querySelector("nav.fixed.bottom-0");
    return {
      bg: style.backgroundColor,
      popover,
      font: style.fontFamily,
      fontSize: parseFloat(style.fontSize),
      transition: style.transitionDuration,
      left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width,
      viewport: document.documentElement.clientWidth,
      live: section?.getAttribute("aria-live") ?? null,
      regionLabel: section?.getAttribute("aria-label") ?? null,
      hiddenFromAT: !!li.closest("[aria-hidden=true], [inert]"),
      closeLabel: close?.getAttribute("aria-label") ?? null,
      onTop: li.contains(hit),
      navTop: nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().top : null,
      dark: document.documentElement.classList.contains("dark"),
      csp: window.__csp,
    };
  });
}

function assertLooks(t, kind, label) {
  assert(t.csp.length === 0, `${label}: no CSP violation on the page (${t.csp.join(", ")})`);
  assert(t.bg === t.popover, `${label}: toast surface is the popover token (${t.bg})`);
  assert(!t.font.startsWith("ui-sans-serif"), `${label}: toast uses the app fonts, not Sonner's (${t.font.slice(0, 40)})`);
  assert(t.fontSize >= 14, `${label}: toast text is ${t.fontSize}px, inside the Thai floor`);
  assert(t.live === "polite" && t.regionLabel?.startsWith("การแจ้งเตือน"), `${label}: toast sits in the aria-live region "${t.regionLabel}"`);
  assert(!t.hiddenFromAT && t.onTop, `${label}: toast is exposed to assistive tech and drawn on top`);
  if (kind === "error") assert(t.closeLabel === "ปิดการแจ้งเตือน", `${label}: error toast has the Thai close button`);
  else assert(t.closeLabel === null, `${label}: success toast has no close button`);
  if (t.viewport >= 1024) {
    assert(t.left > t.viewport / 2 && t.viewport - t.right < 64 && t.top < 64, `${label}: toast is top-right (${Math.round(t.left)}-${Math.round(t.right)} of ${t.viewport}, top ${Math.round(t.top)})`);
  } else {
    assert(Math.abs((t.left + t.right) / 2 - t.viewport / 2) < 2 && t.top < 64, `${label}: toast is top-center (${Math.round(t.left)}-${Math.round(t.right)} of ${t.viewport}, top ${Math.round(t.top)})`);
    assert(t.navTop === null || t.bottom < t.navTop, `${label}: toast stays clear of the bottom navigation (toast bottom ${Math.round(t.bottom)}, nav top ${t.navTop})`);
  }
}

async function login(page, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", USERNAME);
  await page.fill("#login-password", password);
  await page.click("button[type=submit]");
}

async function addExpense(page, merchant) {
  await page.goto(`${BASE}/expenses`, { waitUntil: "networkidle" });
  await page.locator("button:visible", { hasText: /^เพิ่มรายจ่าย$/ }).first().click();
  await page.fill("#expense-amount", "1");
  await page.fill("#expense-merchant", merchant);
  await page.click("#expense-category");
  await page.click("[role=option]:has-text('อาหาร')");
  await page.click("div[role=dialog] button[type=submit]");
}

const surfaces = { light: {}, dark: {} };
let browser;
try {
  browser = await connect();
  const base = browser.contexts()[0];

  const outside = await browser.newContext();
  const guest = await newPage(outside);
  for (const theme of ["light", "dark"]) {
    await setTheme(outside, theme);
    for (const width of [1440, 375]) {
      await guest.setViewportSize({ width, height: width > 1000 ? 900 : 812 });
      await login(guest, "not-the-password");
      const t = await inspectToast(guest, "error", "ไม่ถูกต้อง");
      assert(t.dark === (theme === "dark"), `login ${theme} ${width}: page is in ${theme}`);
      assertLooks(t, "error", `login error ${theme} ${width}`);
      surfaces[theme].error = t.bg;
      await guest.screenshot({ path: `${EVIDENCE}/toast-error-${theme}-${width}.png` });
      await guest.click(`${TOAST}[data-type=error] [data-close-button]`);
      await guest.locator(`${TOAST}[data-type=error]`).waitFor({ state: "detached", timeout: 5_000 });
      assert(true, `login error ${theme} ${width}: close button dismisses the toast`);
    }
  }
  await guest.emulateMedia({ reducedMotion: "reduce" });
  await login(guest, "not-the-password");
  const still = await inspectToast(guest, "error", "ไม่ถูกต้อง");
  assert(still.transition.split(",").every((d) => parseFloat(d) === 0), `reduced motion: toast does not animate (${still.transition})`);
  await outside.close();

  const page = await newPage(base);
  await login(page, PASSWORD);
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  let n = 0;
  for (const theme of ["light", "dark"]) {
    await setTheme(base, theme);
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: width > 1000 ? 900 : 812 });
      const merchant = `${MERCHANT} ${++n}`;
      await addExpense(page, merchant);
      const added = await inspectToast(page, "success", "เพิ่มรายจ่ายเรียบร้อย");
      assert(added.dark === (theme === "dark"), `expense ${theme} ${width}: page is in ${theme}`);
      assertLooks(added, "success", `expense added ${theme} ${width}`);
      surfaces[theme].success = added.bg;
      await page.screenshot({ path: `${EVIDENCE}/toast-success-${theme}-${width}.png` });
      await page.locator(`button[aria-label='ลบรายการ ${merchant}']:visible`).click();
      await page.click("div[role=alertdialog] button:has-text('ลบ')");
      const deleted = await inspectToast(page, "success", "ลบรายจ่ายเรียบร้อย");
      assertLooks(deleted, "success", `expense deleted ${theme} ${width}`);
    }
  }
  assert(surfaces.light.success !== surfaces.dark.success, `toast surface follows the theme (${surfaces.light.success} vs ${surfaces.dark.success})`);

  await setTheme(base, "light");
  await page.setViewportSize({ width: 1440, height: 900 });
  const merchant = `${MERCHANT} ${++n}`;
  await addExpense(page, merchant);
  await page.locator(`${TOAST}[data-type=success]`).first().waitFor();
  await page.route("**/rest/v1/expenses**", (route) => (route.request().method() === "DELETE" ? route.abort() : route.continue()));
  await page.locator(`button[aria-label='ลบรายการ ${merchant}']:visible`).click();
  await page.click("div[role=alertdialog] button:has-text('ลบ')");
  const failedDelete = await inspectToast(page, "error", "");
  assert(await page.locator("div[role=alertdialog]").isVisible(), "failed delete keeps the confirm dialog open");
  assertLooks(failedDelete, "error", "failed delete over its open dialog");
  await page.screenshot({ path: `${EVIDENCE}/toast-error-over-dialog.png` });
  await page.unroute("**/rest/v1/expenses**");
  await page.click("div[role=alertdialog] button:has-text('ลบ')");
  await inspectToast(page, "success", "ลบรายจ่ายเรียบร้อย");
  assert(true, "retrying the delete succeeds");

  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !["", "แม็กซ์"].includes(document.querySelector("#display-name")?.value ?? ""), null, { timeout: 30_000 });
  await page.click("form:has(#display-name) button[type=submit]");
  assertLooks(await inspectToast(page, "success", "บันทึกชื่อที่แสดงแล้ว"), "success", "profile saved unchanged");

  await page.goto(`${BASE}/settings/notifications`, { waitUntil: "networkidle" });
  const toggle = page.locator("[role=switch][aria-label='สรุปรายวัน']");
  const before = await toggle.getAttribute("aria-checked");
  for (let i = 0; i < 2; i++) {
    await toggle.click();
    await page.waitForFunction((el) => !el.hasAttribute("disabled") && !el.hasAttribute("data-disabled"), await toggle.elementHandle());
  }
  await inspectToast(page, "success", "บันทึกการตั้งค่าแล้ว");
  const savedToasts = await page.locator(TOAST, { hasText: "บันทึกการตั้งค่าแล้ว" }).count();
  assert(savedToasts === 1 && (await toggle.getAttribute("aria-checked")) === before, `two toggles show one saved toast (${savedToasts}) and the switch is back where it was`);

  await page.goto(`${BASE}/settings/integrations?discord=cancelled`, { waitUntil: "networkidle" });
  await inspectToast(page, "info", "ยกเลิกการเชื่อมต่อก่อนเสร็จสิ้น");
  await page.waitForURL(`${BASE}/settings/integrations`, { timeout: 15_000 });
  const callbackToasts = await page.locator(TOAST, { hasText: "ยกเลิกการเชื่อมต่อก่อนเสร็จสิ้น" }).count();
  assert(callbackToasts === 1, `Discord callback flag shows one info toast (${callbackToasts}) and leaves the URL`);

  assert(problems.length === 0, `no console errors or CSP reports${problems.length ? `:\n  ${problems.join("\n  ")}` : ""}`);
} catch (e) {
  console.error("FAILED:", e.message);
  failed = true;
} finally {
  await deleteToastExpenses().catch((e) => console.warn(`cleanup: ${e.message}`));
  await browser?.close().catch(() => {});
  edge.kill();
  for (const line of execSync("netstat -ano -p tcp").toString().split("\n")) {
    if (line.includes(`127.0.0.1:${PORT} `) && line.includes("LISTENING")) {
      try { execSync(`taskkill /PID ${line.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
    }
  }
}

async function deleteToastExpenses() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const auth = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!auth.ok) throw new Error(`sign-in for cleanup failed (${auth.status})`);
  const { access_token } = await auth.json();
  const res = await fetch(`${url}/rest/v1/expenses?merchant_name=like.${encodeURIComponent(MERCHANT)}*`, {
    method: "DELETE",
    headers: { apikey, Authorization: `Bearer ${access_token}`, Prefer: "return=representation" },
  });
  if (!res.ok) throw new Error(`delete failed (${res.status})`);
  console.log(`cleanup: removed ${(await res.json()).length} "${MERCHANT}" expense(s) left behind`);
}

process.exit(failed ? 1 : 0);
