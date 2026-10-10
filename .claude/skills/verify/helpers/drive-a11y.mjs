// Accessibility checks on the real app: skip link, 44px touch targets on
// a touch screen, muted-text contrast, field errors linked with
// aria-describedby, a visible keyboard focus ring, and dialogs that keep
// focus inside and close on Escape.
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 9343;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const BASE = "http://localhost:4000";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `va11y-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-username", "verify.bot");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
}

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);

  const desk = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await desk.newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await login(page);
  await page.goto(`${BASE}/incomes`, { waitUntil: "networkidle" });

  await page.keyboard.press("Tab");
  await page.waitForTimeout(200);
  const linkRing = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return s.outlineStyle === "none" ? 0 : parseFloat(s.outlineWidth);
  });
  assert(linkRing >= 2, `focused link shows a ${linkRing}px outline`);
  const skip = await page.evaluate(() => ({ text: document.activeElement?.textContent, visible: document.activeElement?.getBoundingClientRect().width > 1 }));
  assert(skip.text === "ข้ามไปที่เนื้อหาหลัก" && skip.visible, `first Tab reaches a visible skip link (${JSON.stringify(skip)})`);
  await page.keyboard.press("Enter");
  assert(await page.evaluate(() => document.activeElement?.id === "main-content"), "skip link moves focus to the main content");

  const contrast = await page.evaluate(() => {
    const el = document.createElement("p");
    el.className = "text-muted-foreground bg-muted";
    document.body.append(el);
    const { color, backgroundColor } = getComputedStyle(el);
    el.remove();
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = (c) => rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [a, b] = [lum(color), lum(backgroundColor)].sort((x, y) => y - x);
    return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
  });
  assert(contrast >= 4.5, `muted text on bg-muted ${contrast}:1`);

  await page.click("button:has-text('เพิ่มรายรับ')");
  await page.waitForSelector("#income-amount");
  await page.click("div[role=dialog] button[type=submit]");
  const described = await page.evaluate(() => {
    const field = document.querySelector("#income-amount");
    const id = field?.getAttribute("aria-describedby");
    return { id, text: id ? document.getElementById(id)?.textContent : null, invalid: field?.getAttribute("aria-invalid") };
  });
  assert(described.invalid === "true" && described.text?.length > 0, `an invalid field announces its error (${JSON.stringify(described)})`);

  await page.focus("#income-amount");
  for (let i = 0; i < 15; i++) await page.keyboard.press("Tab");
  await page.waitForTimeout(400); // the ring animates in (transition-all)
  assert(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]")), "Tab stays inside the open dialog");
  // A focus ring = a box-shadow spread or an outline of at least 2px.
  const ringWidth = () => page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    const spreads = [...s.boxShadow.matchAll(/0px 0px 0px (\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    const outline = s.outlineStyle === "none" ? 0 : parseFloat(s.outlineWidth);
    return Math.max(outline, ...spreads, 0);
  });
  const dialogRing = await ringWidth();
  assert(dialogRing >= 2, `focused dialog control shows a ${dialogRing}px focus ring`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  assert((await page.locator("div[role=dialog]").count()) === 0, "Escape closes the dialog");
  await desk.close();

  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await touch.newPage();
  phone.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await login(phone);
  await phone.goto(`${BASE}/bills`, { waitUntil: "networkidle" });
  await phone.waitForSelector("ul li button", { timeout: 30_000 });
  const coarse = await phone.evaluate(() => matchMedia("(pointer: coarse)").matches);
  const sizes = await phone.evaluate(() =>
    [...document.querySelectorAll("main button")].filter((b) => b.offsetParent).map((b) => {
      const r = b.getBoundingClientRect();
      return { label: b.getAttribute("aria-label") ?? b.textContent?.trim(), w: Math.round(r.width), h: Math.round(r.height) };
    })
  );
  const small = sizes.filter((s) => s.h < 44 || s.w < 44);
  assert(coarse && sizes.length > 0 && small.length === 0, `touch screen: ${sizes.length} buttons, all ≥44px (too small: ${JSON.stringify(small.slice(0, 3))})`);
  const switchHit = await phone.evaluate(() => {
    const sw = [...document.querySelectorAll("main [data-slot=switch]")].find((el) => el.getBoundingClientRect().width > 0);
    const after = getComputedStyle(sw, "::after");
    const r = sw.getBoundingClientRect();
    return { w: Math.round(r.width - 2 * parseFloat(after.left)), h: Math.round(r.height - 2 * parseFloat(after.top)) };
  });
  assert(switchHit.w >= 44 && switchHit.h >= 44, `switch tap area ${switchHit.w}x${switchHit.h}px`);
  await phone.screenshot({ path: `${EVIDENCE}/a11y-touch-bills.png` });
  const navFont = await phone.evaluate(() => {
    const link = [...document.querySelectorAll("a[href='/bills']")].find((a) => a.offsetParent);
    return getComputedStyle(link).fontSize;
  });
  assert(parseFloat(navFont) >= 12, `bottom navigation label ${navFont}`);
  await touch.close();

  assert(errors.length === 0, `console: ${errors.length} errors ${errors[0] ?? ""}`);
  browser.close();
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
