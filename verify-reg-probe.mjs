import { spawn } from "node:child_process";
import { accessSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";

const BASE = "http://localhost:4000";
function findEdge() {
  for (const p of ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"]) {
    try { accessSync(p); return p; } catch {}
  }
  return null;
}
const profileDir = join(tmpdir(), `verify-reg-${Date.now()}`);
const edge = spawn(findEdge(), ["--headless=new", "--disable-gpu", "--remote-debugging-port=9335", `--user-data-dir=${profileDir}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.connectOverCDP("http://127.0.0.1:9335");
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
page.on("requestfailed", (r) => errors.push("REQFAIL " + r.url() + " " + (r.failure()?.errorText ?? "")));
const email = `verify+reg${randomBytes(3).toString("hex")}@e2etest.local`;
await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
await page.fill("#register-name", "Verify Reg");
await page.fill("#register-email", email);
await page.fill("#register-password", "VerifyReg1234!");
await page.fill("#register-confirm", "VerifyReg1234!");
await page.click("button[type=submit]");
await page.waitForTimeout(9000);
console.log("email:", email);
console.log("url after 9s:", page.url());
const body = await page.locator("body").innerText();
console.log("page text (first 600):", body.slice(0, 600).replace(/\n+/g, " | "));
console.log("console/request errors:", JSON.stringify(errors, null, 1));
await page.screenshot({ path: ".claude/skills/verify/evidence/reg-probe.png" });
await context.close(); browser.close(); edge.kill();
await new Promise((r) => setTimeout(r, 500));
rmSync(profileDir, { recursive: true, force: true });
