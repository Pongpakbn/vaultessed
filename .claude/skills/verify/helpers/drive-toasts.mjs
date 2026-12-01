// Action results are toasts from @pongpakbn/ui (Radix Toast, `li[data-tone]`):
// a wrong login (danger) and an expense added then deleted as the verify user
// (success), at 1440 and 375 in light and dark. Asserts placement (top right;
// full width at the top on phones, clear of the bottom navigation), the overlay
// surface token, the tone stripe, the named notifications region, the Thai close
// button, a failed delete toasting above its open confirm dialog, reduced motion,
// the profile toast, and zero CSP violations. Removes every expense it adds.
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
async function inspectToast(page, tone, text) {
  const toast = page.locator(`${TOAST}[data-tone=${tone}][data-state=open]`, { hasText: text }).first();
  await toast.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(450); // let the pop-in animation finish before measuring
  return toast.evaluate((li) => {
    const probe = document.createElement("div");
    probe.style.background = "var(--wds-color-surface-overlay)";
    document.body.append(probe);
    const overlay = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const style = getComputedStyle(li);
    const title = li.querySelector("div > :first-child");
    const r = li.getBoundingClientRect();
    const region = li.closest("[role=region]");
    const close = li.querySelector("button[aria-label]");
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const nav = document.querySelector("nav.fixed.bottom-0");
    return {
      bg: style.backgroundColor,
      overlay,
      stripe: parseFloat(style.borderInlineStartWidth),
      font: style.fontFamily,
      fontSize: parseFloat(getComputedStyle(title ?? li).fontSize),
      motion: [style.transitionDuration, style.animationDuration].join(","),
      left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width,
      // Toasts stack, so a later one sits lower: placement is checked on the list that holds them.
      listTop: li.parentElement.getBoundingClientRect().top,
      viewport: document.documentElement.clientWidth,
      regionLabel: region?.getAttribute("aria-label") ?? null,
      hiddenFromAT: !!li.closest("[aria-hidden=true], [inert]"),
      // Radix Toast also announces the text through its own live region, created when the toast opens, so it is
      // read even while an open modal has aria-hidden the toast list.
      announced: [...document.querySelectorAll("[aria-live=polite], [aria-live=assertive]")].some((el) =>
        !el.closest("[aria-hidden=true], [inert]") && el.textContent.includes((title ?? li).textContent.trim())),
      closeLabel: close?.getAttribute("aria-label") ?? null,
      onTop: li.contains(hit),
      hitBy: hit ? `${hit.tagName.toLowerCase()}${hit.getAttribute("role") ? `[role=${hit.getAttribute("role")}]` : ""}.${String(hit.className).slice(0, 60)}` : "nothing",
      navTop: nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().top : null,
      dark: document.documentElement.getAttribute("data-theme") === "dark",
      csp: window.__csp,
    };
  });
}

function assertLooks(t, label) {
  assert(t.csp.length === 0, `${label}: no CSP violation on the page (${t.csp.join(", ")})`);
  assert(t.bg === t.overlay, `${label}: toast surface is the overlay token (${t.bg})`);
  assert(t.stripe >= 4, `${label}: toast has the tone stripe on its start edge (${t.stripe}px)`);
  assert(!t.font.startsWith("ui-sans-serif"), `${label}: toast uses the app fonts (${t.font.slice(0, 40)})`);
  assert(t.fontSize >= 16, `${label}: toast title is ${t.fontSize}px (label-lg)`);
  assert(t.regionLabel?.startsWith("การแจ้งเตือน"), `${label}: toast sits in the notifications region "${t.regionLabel}"`);
  assert((!t.hiddenFromAT || t.announced) && t.onTop, `${label}: toast reaches assistive tech${t.hiddenFromAT ? " (announced through the live region; the list is aria-hidden behind the open modal)" : ""} and is drawn on top${t.onTop ? "" : ` (covered by ${t.hitBy})`}`);
  assert(t.closeLabel === "ปิดการแจ้งเตือน", `${label}: toast has the Thai close button`);
  if (t.viewport >= 1024) {
    assert(t.left > t.viewport / 2 && t.viewport - t.right < 64 && t.listTop < 64, `${label}: toast is top-right (${Math.round(t.left)}-${Math.round(t.right)} of ${t.viewport}, list top ${Math.round(t.listTop)})`);
  } else {
    assert(Math.abs((t.left + t.right) / 2 - t.viewport / 2) < 2 && t.listTop < 64, `${label}: toast spans the top of the screen (${Math.round(t.left)}-${Math.round(t.right)} of ${t.viewport}, list top ${Math.round(t.listTop)})`);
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

/** Rows open a detail dialog; delete is in there, then a confirmation. */
async function deleteExpense(page, merchant) {
  await page.locator(`button[aria-label^='ดูรายละเอียดรายจ่าย ${merchant} ']:visible`).first().click();
  await page.locator("div[role=dialog] button", { hasText: "ลบรายการ" }).click();
  await page.click("div[role=alertdialog] button:has-text('ลบ')");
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
      const t = await inspectToast(guest, "danger", "ไม่ถูกต้อง");
      assert(t.dark === (theme === "dark"), `login ${theme} ${width}: page is in ${theme}`);
      assertLooks(t, `login error ${theme} ${width}`);
      surfaces[theme].error = t.bg;
      await guest.screenshot({ path: `${EVIDENCE}/toast-error-${theme}-${width}.png` });
      await guest.click(`${TOAST}[data-tone=danger] button[aria-label='ปิดการแจ้งเตือน']`);
      await guest.locator(`${TOAST}[data-tone=danger]`).waitFor({ state: "detached", timeout: 5_000 });
      assert(true, `login error ${theme} ${width}: close button dismisses the toast`);
    }
  }
  await guest.emulateMedia({ reducedMotion: "reduce" });
  await login(guest, "not-the-password");
  const still = await inspectToast(guest, "danger", "ไม่ถูกต้อง");
  // Reduced motion sets durations to 0.01ms (instant, while animation events still fire), not to 0.
  assert(still.motion.split(",").every((d) => parseFloat(d) < 0.001), `reduced motion: toast does not animate (${still.motion})`);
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
      assertLooks(added, `expense added ${theme} ${width}`);
      surfaces[theme].success = added.bg;
      await page.screenshot({ path: `${EVIDENCE}/toast-success-${theme}-${width}.png` });
      await deleteExpense(page, merchant);
      const deleted = await inspectToast(page, "success", "ลบรายจ่ายเรียบร้อย");
      assertLooks(deleted, `expense deleted ${theme} ${width}`);
    }
  }
  assert(surfaces.light.success !== surfaces.dark.success, `toast surface follows the theme (${surfaces.light.success} vs ${surfaces.dark.success})`);

  await setTheme(base, "light");
  await page.setViewportSize({ width: 1440, height: 900 });
  const merchant = `${MERCHANT} ${++n}`;
  await addExpense(page, merchant);
  await page.locator(`${TOAST}[data-tone=success]`).first().waitFor();
  await page.route("**/rest/v1/expenses**", (route) => (route.request().method() === "DELETE" ? route.abort() : route.continue()));
  await deleteExpense(page, merchant);
  const failedDelete = await inspectToast(page, "danger", "");
  assert(await page.locator("div[role=alertdialog]").isVisible(), "failed delete keeps the confirm dialog open");
  assertLooks(failedDelete, "failed delete over its open dialog");
  await page.screenshot({ path: `${EVIDENCE}/toast-error-over-dialog.png` });
  await page.unroute("**/rest/v1/expenses**");
  await page.click("div[role=alertdialog] button:has-text('ลบ')");
  await inspectToast(page, "success", "ลบรายจ่ายเรียบร้อย");
  assert(true, "retrying the delete succeeds");

  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !["", "แม็กซ์"].includes(document.querySelector("#display-name")?.value ?? ""), null, { timeout: 30_000 });
  await page.click("form:has(#display-name) button[type=submit]");
  assertLooks(await inspectToast(page, "success", "บันทึกชื่อที่แสดงแล้ว"), "profile saved unchanged");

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
