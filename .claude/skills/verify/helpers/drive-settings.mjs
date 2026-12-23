// Settings master-detail and change password, as the verify account.
// Direct load and in-app switching of every category at 1440 and 375
// wide, theme switch from the sidebar button, a real password change
// and back (restored with the admin API if any step fails), then
// logout and login again. Screenshots go to evidence/.
//   node .claude/skills/verify/helpers/drive-settings.mjs [baseUrl]
import { execSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";

process.loadEnvFile(".env.local");
const BASE = process.argv[2] ?? "http://localhost:4000";
const PORT = 9346;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? fileURLToPath(new URL("../evidence/", import.meta.url));
const EMAIL = "verify.bot@e2etest.local";
const USERNAME = "verify.bot";
const PASSWORD = process.env.VERIFY_PASSWORD;
if (!PASSWORD) throw new Error("missing VERIFY_PASSWORD in .env.local; set it, then run ensure-user.mjs");
const TEMP_PASSWORD = `Tmp-${randomBytes(9).toString("base64url")}`;
const SECTIONS = [
  ["/settings", "Profile and account"],
  ["/settings/security", "Security"],
  ["/settings/finance", "Finances"],
  ["/settings/about", "About"],
];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const canSignIn = async (password) => {
  const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email: EMAIL, password });
  return !error;
};

mkdirSync(EVIDENCE, { recursive: true });
let failed = false;
let passwordAtRisk = false;
let page = null;
const problems = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) { failed = true; throw new Error(m); } };

const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vsettings-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) problems.push(`${page.url()} ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => problems.push(`${page.url()} pageerror ${e.message.slice(0, 200)}`));

  const panelTitle = () => page.locator("#settings-panel-title").innerText();
  const current = () => page.locator("nav[aria-label='Settings sections'] a[aria-current='page']");
  const login = async (password) => {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await page.fill("#login-username", USERNAME);
    await page.fill("#login-password", password);
    await page.click("button[type=submit]");
    await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  };
  const changePassword = async (from, to, confirm = to) => {
    await page.fill("#current-password", from);
    await page.fill("#new-password", to);
    await page.fill("#confirm-new-password", confirm);
    await page.click("form button[type=submit]:has-text('Change password')");
  };

  await login(PASSWORD);

  for (const [path, label] of SECTIONS) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const title = await panelTitle();
    const active = await current().getAttribute("href");
    assert(title === label && active === path && (await current().count()) === 1, `direct load ${path}: panel "${title}", one active item ${active}`);
    await page.screenshot({ path: `${EVIDENCE}/settings-1440${path.replaceAll("/", "-")}.png`, fullPage: true });
  }
  assert((await page.locator("h1", { hasText: /^Settings$/ }).count()) === 1, "page title Settings stays in the layout");

  for (const [path, label] of [...SECTIONS.slice(1), SECTIONS[0]]) {
    const start = Date.now();
    await page.click(`nav[aria-label='Settings sections'] a[href='${path}']`);
    await page.waitForURL(`${BASE}${path}`, { timeout: 30_000 });
    await page.waitForFunction((l) => document.querySelector("#settings-panel-title")?.textContent === l, label, { timeout: 30_000 });
    console.log(`switch to ${path} ${Date.now() - start}ms`);
  }
  assert(true, "category switching in-app reaches every panel");

  // The theme switch is the sidebar button (settings no longer has a theme page). It sets light or dark
  // explicitly, so a "system" preference comes back as whichever theme was showing.
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  const htmlTheme = () => page.evaluate(() => document.documentElement.getAttribute("data-theme"));
  const themeBefore = await htmlTheme();
  if (themeBefore !== "dark") await page.click("button[aria-label='Switch to dark theme']");
  await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");
  await page.screenshot({ path: `${EVIDENCE}/settings-dark.png`, fullPage: true });
  await page.reload({ waitUntil: "networkidle" });
  assert((await htmlTheme()) === "dark", "dark theme set from the sidebar survives a reload");
  await page.click("button[aria-label='Switch to light theme']");
  await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "light");
  assert(true, "switching back to light repaints");
  if (themeBefore === "dark") await page.click("button[aria-label='Switch to dark theme']");

  await page.goto(`${BASE}/settings/security`, { waitUntil: "networkidle" });
  assert((await page.locator("#current-password").getAttribute("autocomplete")) === "current-password" && (await page.locator("#new-password").getAttribute("autocomplete")) === "new-password", "password fields carry autocomplete hints");
  await changePassword(PASSWORD, TEMP_PASSWORD, `${TEMP_PASSWORD}x`);
  await page.waitForSelector("text=The two passwords do not match");
  assert(true, "mismatched confirmation is caught in the form");
  await changePassword("not-the-password", TEMP_PASSWORD);
  await page.waitForSelector("text=The current password is wrong", { timeout: 30_000 });
  assert(await canSignIn(PASSWORD), "wrong current password leaves the password unchanged");
  await page.screenshot({ path: `${EVIDENCE}/settings-security-wrong-current.png`, fullPage: true });

  passwordAtRisk = true;
  await changePassword(PASSWORD, TEMP_PASSWORD);
  await page.waitForSelector("li[data-tone]:has-text('Password changed')", { timeout: 30_000 });
  const cleared = await page.$$eval("form input[type=password]", (inputs) => inputs.every((i) => i.value === ""));
  assert(cleared, "success message shows and the fields are cleared");
  assert((await canSignIn(TEMP_PASSWORD)) && !(await canSignIn(PASSWORD)), "the new password signs in and the old one no longer does");
  await page.screenshot({ path: `${EVIDENCE}/settings-security-changed.png`, fullPage: true });

  await page.goto(`${BASE}/expenses`, { waitUntil: "networkidle" });
  assert(page.url() === `${BASE}/expenses`, "session survives the password change");

  await page.goto(`${BASE}/settings/security`, { waitUntil: "networkidle" });
  await changePassword(TEMP_PASSWORD, PASSWORD);
  await page.waitForSelector("li[data-tone]:has-text('Password changed')", { timeout: 30_000 });
  assert(await canSignIn(PASSWORD), "changed back to the original password");
  passwordAtRisk = false;

  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  // Logout is the icon button beside the user in the sidebar footer.
  await page.click("button[aria-label='Sign out']");
  await page.waitForURL(`${BASE}/login`, { timeout: 30_000 });
  await login(PASSWORD);
  assert(true, "logout from /settings and login again");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${BASE}/settings/about`, { waitUntil: "networkidle" });
  const strip = await page.locator("nav[aria-label='Settings sections']").evaluate((nav) => {
    const box = nav.getBoundingClientRect();
    const active = nav.querySelector("a[aria-current='page']").getBoundingClientRect();
    return { scrolls: nav.scrollWidth > nav.clientWidth, activeVisible: active.left >= box.left - 1 && active.right <= box.right + 1, pageOverflow: document.scrollingElement.scrollWidth - window.innerWidth };
  });
  assert(strip.scrolls && strip.activeVisible, `375: tab strip scrolls sideways and the active tab is in view (${JSON.stringify(strip)})`);
  assert(strip.pageOverflow <= 0, `375: page itself does not scroll sideways (${strip.pageOverflow}px)`);
  await page.screenshot({ path: `${EVIDENCE}/settings-375-about.png` });
  await page.click("nav[aria-label='Settings sections'] a[href='/settings/security']");
  await page.waitForFunction(() => document.querySelector("#settings-panel-title")?.textContent === "Security", null, { timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/settings-375-security.png` });
  for (const [path, label] of SECTIONS) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);
    assert((await panelTitle()) === label && overflow <= 0, `375: ${path} loads with no sideways page scroll (${overflow}px)`);
  }

  assert(problems.length === 0, `no console or page errors${problems.length ? `:\n  ${problems.join("\n  ")}` : ""}`);
  await browser.close();
} catch (e) {
  console.error("FAILED:", e.message);
  failed = true;
  if (page) {
    const shown = await page.locator("li[data-tone], [role=alert], p.text-destructive").allInnerTexts().catch(() => []);
    console.error(`on screen at ${page.url()}: ${JSON.stringify(shown)}`);
    await page.screenshot({ path: `${EVIDENCE}/settings-failure.png`, fullPage: true }).catch(() => {});
  }
} finally {
  if (passwordAtRisk || !(await canSignIn(PASSWORD))) {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const user = data.users.find((u) => u.email === EMAIL);
    if (user) await admin.auth.admin.updateUserById(user.id, { password: PASSWORD });
    console.log(`restored the verify password with the admin API: ${await canSignIn(PASSWORD)}`);
  }
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
