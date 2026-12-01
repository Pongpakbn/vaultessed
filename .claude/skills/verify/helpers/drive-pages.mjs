// Visits every signed-in page (full load, then client-side navigation
// through the sidebar) and fails on any console error, page error, or
// CSP violation. Prints how long each navigation took until the page's
// data replaced its skeleton.
//   node .claude/skills/verify/helpers/drive-pages.mjs [baseUrl]
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 9344;
const BASE = process.argv[2] ?? "http://localhost:4000";
const PAGES = ["/", "/expenses", "/incomes", "/bills", "/budgets", "/reports", "/goals", "/statements", "/accounts", "/balance-review", "/settings", "/settings/security", "/settings/finance", "/settings/notifications", "/settings/integrations", "/settings/appearance", "/settings/about"];
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vpages-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const problems = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };

const settled = (page) => page.waitForFunction(() => !document.querySelector("[aria-busy=true], [data-slot=skeleton]"), null, { timeout: 30_000 });

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP violation: ${e.violatedDirective} blocked ${e.blockedURI}`));
  });
  const page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("React DevTools")) problems.push(`${page.url()} ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => problems.push(`${page.url()} pageerror ${e.message.slice(0, 200)}`));
  page.on("response", async (r) => {
    if (r.status() < 400) return;
    const auth = r.request().headers()["authorization"] ?? "";
    let role = "no bearer";
    try { role = `role=${JSON.parse(Buffer.from(auth.split(".")[1], "base64url").toString()).role}`; } catch {}
    const body = (await r.text().catch(() => "")).slice(0, 160);
    problems.push(`${page.url()} HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 120)} (${role}) ${body}`);
  });

  const login = await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  const csp = login.headers()["content-security-policy"] ?? "";
  assert(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(csp), "login response carries a nonce CSP");
  // Scripts that Next's loader adds later are trusted via 'strict-dynamic';
  // what must carry the nonce is every script tag in the server's HTML.
  const tags = (await login.text()).match(/<script\b[^>]*>/g) ?? [];
  const unnonced = tags.filter((tag) => !/\snonce="/.test(tag));
  assert(tags.length > 0 && unnonced.length === 0, `all ${tags.length} script tags in the HTML carry the nonce${unnonced.length ? `: ${unnonced.join(" ")}` : ""}`);
  await page.fill("#login-username", "verify.bot");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await settled(page);
  // Charts live on the reports page (the dashboard has none since its redesign).
  await page.goto(`${BASE}/reports`, { waitUntil: "networkidle" });
  await settled(page);
  await page.waitForSelector(".recharts-surface", { timeout: 30_000 }).catch(() => {});
  assert(await page.locator(".recharts-surface").count() > 0, "reports charts render under the CSP");

  for (const path of PAGES) {
    const start = Date.now();
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await settled(page);
    console.log(`full load ${path} ${res.status()} ${Date.now() - start}ms`);
  }

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await settled(page);
  for (const path of PAGES.slice(1)) {
    const link = page.locator(`nav a[href="${path}"]`).first();
    if (!(await link.count())) continue;
    const start = Date.now();
    await link.click();
    await page.waitForURL(`${BASE}${path}`, { timeout: 30_000 });
    await settled(page);
    console.log(`client nav ${path} ${Date.now() - start}ms`);
  }

  assert(problems.length === 0, `no console errors, page errors, or CSP violations${problems.length ? `:\n  ${problems.join("\n  ")}` : ""}`);
  await browser.close();
} catch (error) {
  console.log(`FAIL ${error.message}`);
  failed = true;
} finally {
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
