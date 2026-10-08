// A failed profile load right after login must never show the demo
// profile ("แม็กซ์") to a signed-in user. Injects 401s on the profiles
// read: once (a transient blip, which must recover by itself) and on
// every attempt (which must fall back to the user's own name or email).
import { execSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 9348;
const BASE = "http://localhost:4000";
const DEMO_NAME = "แม็กซ์";
const REAL_NAME = "ตัวตรวจสอบระบบ";
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vprof-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };

async function sidebarNameAfterLogin(browser, failures) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  let failed401 = 0;
  await page.route(/\/rest\/v1\/profiles\?/, (route) => {
    if (route.request().method() === "GET" && failed401 < failures) {
      failed401++;
      return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ code: "PGRST301", message: "injected" }) });
    }
    return route.continue();
  });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", "verify.bot@e2etest.local");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await page.waitForTimeout(6000); // longer than every retry delay
  const name = (await page.locator("aside a[href='/settings'] .font-medium").first().innerText()).trim();
  await context.close();
  return { name, failed401 };
}

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);

  const once = await sidebarNameAfterLogin(browser, 1);
  assert(once.failed401 === 1 && once.name === REAL_NAME, `one injected 401: sidebar shows "${once.name}" (want "${REAL_NAME}")`);

  const always = await sidebarNameAfterLogin(browser, Infinity);
  assert(always.failed401 >= 1 && always.name !== DEMO_NAME && always.name.length > 0, `every read fails (${always.failed401}x): sidebar shows "${always.name}", not the demo "${DEMO_NAME}"`);

  await browser.close();
} catch (error) {
  console.log(`FAIL ${error.message}`);
  failed = true;
} finally {
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
