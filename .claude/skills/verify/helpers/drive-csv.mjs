// CSV export on /expenses and /incomes, and the /expenses/import preview
// against the verify account's seed rows: withdrawals preview as
// expenses, the salary deposit as an income. With --import it also
// imports, checks /expenses and /incomes, re-imports the same file
// (expects every importable row duplicate), and undoes the batch; that
// part needs migration 027 applied.
//   node .claude/skills/verify/helpers/drive-csv.mjs [--import]
import { execSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 9346;
const BASE = "http://localhost:4000";
const IMPORT = process.argv.includes("--import");
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `vcsv-${Date.now()}`)}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let failed = false;
const problems = [];
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };

// The seed (ensure-user.mjs) has ก๋วยเตี๋ยว 120 on the 1st of this month.
const bkk = new Date(Date.now() + 7 * 3600_000);
const month = bkk.toISOString().slice(5, 7);
const be2 = String(bkk.getUTCFullYear() + 543).slice(2);
const ce = bkk.getUTCFullYear();
const dir = mkdtempSync(join(tmpdir(), "vcsv-"));
const file = join(dir, "statement.csv");
writeFileSync(file, [
  "วันที่,รายการ,รายละเอียด,ถอนเงิน,ฝากเงิน,ยอดคงเหลือ",
  `02/${month}/${be2},ชำระเงิน,ร้านก๋วยเตี๋ยว,120.00,,9880.00`,
  `03/${month}/${ce + 543},ชำระเงิน,"GrabFood, สาขา 1",250.50,,9629.50`,
  `04/${month}/${ce},รับโอน,เงินเดือน verify csv,,"15,000.00",24629.50`,
  `05/${month}/${be2},ชำระเงิน,BTS verify csv,45.00,,24584.50`,
  `xx/${month}/${be2},ชำระเงิน,อ่านไม่ได้,10.00,,24574.50`,
].join("\r\n"));

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url().slice(0, 120)}`); });
  page.on("pageerror", (e) => problems.push(`pageerror ${e.message.slice(0, 200)}`));

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", "verify.bot@e2etest.local");
  await page.fill("#login-password", "VerifyBot1234!");
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 30_000 });

  for (const [path, header] of [["/expenses", "วันที่,ร้านค้า/รายการ,หมวดหมู่,จำนวนเงิน"], ["/incomes", "วันที่,ประเภทรายรับ,จำนวนเงิน"]]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const exportButton = page.getByRole("button", { name: "ส่งออก CSV" });
    await exportButton.waitFor();
    await page.waitForFunction(() => !document.querySelector("[data-slot=skeleton]"));
    const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
    const text = readFileSync(await download.path(), "utf8");
    const lines = text.split("\r\n").filter(Boolean);
    assert(text.startsWith("\uFEFF") && lines[0].includes(header), `${path} export ${download.suggestedFilename()}: BOM + Thai header, ${lines.length - 1} rows`);
    assert(lines.length > 1, `${path} export has data rows`);
  }

  await page.goto(`${BASE}/expenses`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "นำเข้า CSV" }).click();
  await page.waitForURL(`${BASE}/expenses/import`);
  await page.setInputFiles("#csv-file", file);
  const summary = page.locator("p[aria-live=polite]", { hasText: "จะนำเข้า" });
  await summary.waitFor({ timeout: 20_000 });
  const summaryText = (await summary.innerText()).replace(/\s+/g, " ");
  assert(summaryText === "จะนำเข้า รายจ่าย 2 · รายรับ 1 · ซ้ำ 1 · ข้าม 1", `preview counts: "${summaryText}"`);
  const grabCategory = await page.getByLabel(/หมวดหมู่ของ .*GrabFood/).first().inputValue();
  assert(grabCategory === "อาหาร", `GrabFood guessed as ${grabCategory}`);
  const dupChecked = await page.getByLabel(/นำเข้า .*ร้านก๋วยเตี๋ยว/).first().isChecked();
  assert(!dupChecked, "the LINE/seed duplicate starts unticked");
  const salaryType = await page.getByLabel(/ประเภทรายรับของ .*เงินเดือน verify csv/).first().inputValue();
  assert(salaryType === "เงินเดือน", `salary deposit is an income guessed as ${salaryType}`);
  const salaryChecked = await page.getByLabel(/นำเข้า .*เงินเดือน verify csv/).first().isChecked();
  assert(salaryChecked, "the salary income starts ticked");
  await page.screenshot({ path: join(dir, "import-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 375, height: 812 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `no horizontal page overflow at 375px (${overflow}px)`);
  await page.screenshot({ path: join(dir, "import-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });

  if (IMPORT) {
    await page.getByRole("button", { name: /^นำเข้า 3 รายการ$/ }).click();
    await page.getByText("นำเข้าแล้ว รายจ่าย 2 · รายรับ 1 รายการ").first().waitFor({ timeout: 20_000 });
    assert(true, "imported 2 expenses and 1 income");
    await page.goto(`${BASE}/expenses`, { waitUntil: "networkidle" });
    assert(await page.getByText("BTS verify csv").first().isVisible(), "imported expense shows on /expenses");
    await page.goto(`${BASE}/incomes`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector("[data-slot=skeleton]"));
    assert(await page.getByText("เงินเดือน verify csv").first().isVisible(), "imported income shows on /incomes");
    await page.goto(`${BASE}/expenses/import`, { waitUntil: "networkidle" });
    await page.setInputFiles("#csv-file", file);
    await summary.waitFor({ timeout: 20_000 });
    const again = (await summary.innerText()).replace(/\s+/g, " ");
    assert(again === "จะนำเข้า รายจ่าย 0 · รายรับ 0 · ซ้ำ 4 · ข้าม 1", `re-import sees every importable row as duplicate: "${again}"`);
    await page.getByRole("button", { name: "ยกเลิกการนำเข้า" }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "ยกเลิกการนำเข้า" }).click();
    await page.getByText(/ยกเลิกการนำเข้า ".*" แล้ว/).waitFor({ timeout: 15_000 });
    await page.goto(`${BASE}/expenses`, { waitUntil: "networkidle" });
    assert(!(await page.getByText("BTS verify csv").count()), "undo removed the imported expenses");
    await page.goto(`${BASE}/incomes`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector("[data-slot=skeleton]"));
    assert(!(await page.getByText("เงินเดือน verify csv").count()), "undo removed the imported income");
  }

  assert(problems.length === 0, `no console errors${problems.length ? `:\n  ${problems.join("\n  ")}` : ""}`);
  console.log(`screenshots: ${dir}`);
  await browser.close();
} catch (error) {
  console.log(`FAIL ${error.message}`);
  failed = true;
} finally {
  edge.kill();
  for (const l of execSync("netstat -ano -p tcp").toString().split("\n")) if (l.includes(`127.0.0.1:${PORT} `) && l.includes("LISTENING")) try { execSync(`taskkill /PID ${l.trim().split(/\s+/).pop()} /T /F`, { stdio: "ignore" }); } catch {}
}
process.exit(failed ? 1 : 0);
