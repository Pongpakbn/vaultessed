// Accessibility checks on the real app: skip link, 44px touch targets on
// a touch screen, muted-text contrast, field errors linked with
// aria-describedby, a visible keyboard focus ring, and dialogs that keep
// focus inside and close on Escape.
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { BASE, signIn } from "./session.mjs";

const PORT = 9343;
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR ?? ".claude/skills/verify/evidence";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `va11y-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const errors = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);

  const desk = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await desk.newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) errors.push(m.text().slice(0, 160)); });
  await signIn(page, BASE);
  await page.goto(`${BASE}/incomes`, { waitUntil: "networkidle" });

  await page.keyboard.press("Tab");
  await page.waitForTimeout(200);
  const linkRing = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return s.outlineStyle === "none" ? 0 : parseFloat(s.outlineWidth);
  });
  assert(linkRing >= 2, `focused link shows a ${linkRing}px outline`);
  const skip = await page.evaluate(() => ({ text: document.activeElement?.textContent, visible: document.activeElement?.getBoundingClientRect().width > 1 }));
  assert(skip.text === "Skip to main content" && skip.visible, `first Tab reaches a visible skip link (${JSON.stringify(skip)})`);
  await page.keyboard.press("Enter");
  assert(await page.evaluate(() => document.activeElement?.id === "main-content"), "skip link moves focus to the main content");

  const contrast = await page.evaluate(() => {
    const el = document.createElement("p");
    el.className = "text-text-secondary bg-background-canvas";
    document.body.append(el);
    const { color, backgroundColor } = getComputedStyle(el);
    el.remove();
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = (c) => rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [a, b] = [lum(color), lum(backgroundColor)].sort((x, y) => y - x);
    return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
  });
  assert(contrast >= 4.5, `secondary text on the canvas ${contrast}:1`);

  await page.goto(`${BASE}/incomes`, { waitUntil: "networkidle" }); // Enter above may have followed a link
  await page.click("button:has-text('Add cash entry'):visible");
  await page.waitForSelector("#income-amount");
  await page.click("div[role=dialog] button[type=submit]");
  const described = await page.evaluate(() => {
    const field = document.querySelector("#income-amount");
    const id = field?.getAttribute("aria-describedby");
    return { id, text: (id ?? "").split(/\s+/).map((one) => document.getElementById(one)?.textContent ?? "").join(" ").trim(), invalid: field?.getAttribute("aria-invalid") };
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
  await signIn(phone, BASE);
  await phone.goto(`${BASE}/bills`, { waitUntil: "networkidle" });
  await phone.waitForSelector("ul li button", { timeout: 30_000 });
  const coarse = await phone.evaluate(() => matchMedia("(pointer: coarse)").matches);
  // The area that really answers a tap, which can be larger than what is drawn (IconButton adds an invisible margin).
  const sizes = await phone.evaluate(() => {
    const reach = (el, dx, dy) => {
      const r = el.getBoundingClientRect();
      const hits = (n) => { const at = document.elementFromPoint(r.x + r.width / 2 + dx * n, r.y + r.height / 2 + dy * n); return !!at && (el.contains(at) || [...(el.labels ?? [])].some((label) => label.contains(at))); };
      let n = 0;
      while (n < 400 && hits(n + 0.5)) n += 0.5;
      return n;
    };
    return [...document.querySelectorAll("main button")].filter((b) => b.offsetParent && !b.disabled).map((el) => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      return { label: el.getAttribute("aria-label") ?? el.textContent?.trim(), role: el.getAttribute("role"), w: Math.round(reach(el, -1, 0) + reach(el, 1, 0)), h: Math.round(reach(el, 0, -1) + reach(el, 0, 1)) };
    });
  });
  const small = sizes.filter((s) => s.h < 44 || s.w < 44);
  assert(coarse && sizes.length > 0 && small.length === 0, `touch screen: ${sizes.length} buttons and switches, tap area ≥44px (too small: ${JSON.stringify(small)})`);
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
