// Idempotent verify account: ensures the Supabase user exists with
// the password in VERIFY_PASSWORD (.env.local), is email-confirmed, has a profile name and the
// login username, and has seed data for the current Bangkok month.
// Prints credentials JSON. Never depends on hand-set passwords — it
// resets them via the admin API when they drift.
import { readFileSync } from "node:fs";

const EMAIL = "verify.bot@e2etest.local";
const USERNAME = "verify.bot";
const NAME = "ตัวตรวจสอบระบบ";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [
      l.slice(0, l.indexOf("=")).trim(),
      l.slice(l.indexOf("=") + 1).trim(),
    ])
);
const BASE = env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
if (!BASE || !SERVICE) {
  console.error("missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
// Never in the code: this repo is public at times, and the account is on the project .env.local points at.
const PASSWORD = env.VERIFY_PASSWORD;
if (!PASSWORD) {
  console.error("missing VERIFY_PASSWORD in .env.local (any long random value; this script sets it on the account)");
  process.exit(1);
}
const userHeaders = {
  apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? SERVICE,
  "Content-Type": "application/json",
};
const adminHeaders = {
  apikey: SERVICE,
  Authorization: `Bearer ${SERVICE}`,
  "Content-Type": "application/json",
};

async function j(url, opts) {
  const res = await fetch(url, opts);
  const body = await res.json().catch(() => ({}));
  return { res, body };
}

// 1. Sign-in with the known password?
const signIn = await j(`${BASE}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: userHeaders,
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
if (signIn.res.ok) {
  await seed(signIn.body.user.id);
  console.log(JSON.stringify({ username: USERNAME, email: EMAIL, password: PASSWORD, userId: signIn.body.user.id, repaired: false }));
  process.exit(0);
}

// 2. Otherwise create it (email_confirm: true — no email round-trip).
const create = await j(`${BASE}/auth/v1/admin/users`, {
  method: "POST",
  headers: adminHeaders,
  body: JSON.stringify({ email: EMAIL, password: PASSWORD, email_confirm: true, user_metadata: { display_name: NAME, username: USERNAME } }),
});
if (create.res.status === 201) {
  await seed(create.body.id, create.res.ok);
  console.log(JSON.stringify({ username: USERNAME, email: EMAIL, password: PASSWORD, userId: create.body.id, repaired: "created" }));
  process.exit(0);
}

// 3. Exists but the password drifted → find id, reset password.
const list = await j(`${BASE}/auth/v1/admin/users?per_page=1000`, { headers: adminHeaders });
const found = list.body.users?.find((u) => u.email === EMAIL);
if (!found) {
  console.error("account lookup failed:", create.body, list.body);
  process.exit(1);
}
const reset = await j(`${BASE}/auth/v1/admin/users/${found.id}`, {
  method: "PUT",
  headers: adminHeaders,
  body: JSON.stringify({ password: PASSWORD, email_confirm: true }),
});
if (!reset.res.ok) {
  console.error("password reset failed:", reset.body);
  process.exit(1);
}
await seed(found.id, true);
console.log(JSON.stringify({ username: USERNAME, email: EMAIL, password: PASSWORD, userId: found.id, repaired: "password" }));

// Older seeds left copies of the seed bills, and an old helper left
// "verify bill…" rows; both inflate the bill totals every check reads.
// Keep the oldest copy of each seed bill and drop the throwaway rows.
// Bills other helpers create under their own names are left alone.
async function dedupeBills(userId) {
  const SEED_BILLS = new Set(["ค่าเช่าบ้าน", "ค่ามือถือ"]);
  const { body: bills } = await j(
    `${BASE}/rest/v1/recurring_bills?select=id,name&user_id=eq.${userId}&order=created_at.asc`,
    { headers: adminHeaders }
  );
  if (!Array.isArray(bills)) return;
  const seen = new Set();
  const drop = bills.filter((bill) => {
    if (bill.name.startsWith("verify bill")) return true;
    if (!SEED_BILLS.has(bill.name)) return false;
    if (seen.has(bill.name)) return true;
    seen.add(bill.name);
    return false;
  });
  if (drop.length === 0) return;
  const res = await fetch(
    `${BASE}/rest/v1/recurring_bills?user_id=eq.${userId}&id=in.(${drop.map((b) => b.id).join(",")})`,
    { method: "DELETE", headers: adminHeaders }
  );
  if (!res.ok) {
    console.error("bill dedupe failed:", res.status, await res.text());
    process.exit(1);
  }
  console.error(`removed ${drop.length} duplicate/throwaway bill(s)`);
}

// Seed the current Bangkok month once (skips when data exists).
// Column names mirror the app's own data-layer row types
// (expenses.merchant_name, incomes.income_type — NOT guessed).
async function seed(userId) {
  const profile = await fetch(`${BASE}/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ display_name: NAME, username: USERNAME }),
  });
  if (!profile.ok) {
    // PGRST204 "username column" means migration 030 is not applied yet.
    console.error("profile repair failed:", profile.status, await profile.text());
    process.exit(1);
  }
  await dedupeBills(userId);

  const bkk = new Date(Date.now() + 7 * 3600_000);
  const month = bkk.toISOString().slice(0, 7);
  // "Has data" means data dated THIS month: any-month checks skipped the seed for good once the
  // calendar moved on, and the dashboard showed ฿0.00 for the new month.
  const has = async (table, monthColumn) => {
    const inMonth = monthColumn ? `&${monthColumn}=gte.${month}-01` : "";
    const rows = await j(`${BASE}/rest/v1/${table}?select=id&user_id=eq.${userId}${inMonth}&limit=1`, { headers: adminHeaders });
    return Array.isArray(rows.body) && rows.body.length > 0;
  };
  if (await has("expenses", "expense_date")) return;
  const post = async (table, rows) => {
    const res = await fetch(`${BASE}/rest/v1/${table}`, {
      method: "POST",
      headers: { ...adminHeaders, Prefer: "return=minimal" },
      body: JSON.stringify(rows),
    });
    if (!res.ok) {
      console.error(`seed insert into ${table} failed:`, res.status, await res.text());
      process.exit(1);
    }
  };
  if (!(await has("incomes", "income_date"))) await post("incomes", [{ user_id: userId, income_type: "เงินเดือน", source: "web", amount: 45000, income_date: `${month}-01` }]);
  await post("expenses", [
    ["อาหาร", 120, "ก๋วยเตี๋ยว", "confirmed", "เงินสด"],
    ["เดินทาง", 45, "รถไฟฟ้า", "confirmed", "บัตร"],
    ["อาหาร", 380, "ซูชิ", "confirmed", "โอนเงิน"],
  ].map(([category, amount, merchant, status, payment], i) => ({
    user_id: userId, category, amount, merchant_name: merchant,
    expense_date: `${month}-0${i + 1}`, status, payment_method: payment, source: "web",
  })));
  if (!(await has("recurring_bills"))) await post("recurring_bills", [
    { user_id: userId, name: "ค่าเช่าบ้าน", amount: 6500, due_day: 5, category: "ที่อยู่อาศัย", is_active: true },
    { user_id: userId, name: "ค่ามือถือ", amount: 450, due_day: 12, category: "เดินทาง", is_active: true },
  ]);
  if (!(await has("budgets", "month_start"))) await post("budgets", [
    { user_id: userId, category: "อาหาร", amount: 8000, month_start: `${month}-01` },
    { user_id: userId, category: "เดินทาง", amount: 3000, month_start: `${month}-01` },
  ]);

  // Prove the seed landed — an unchecked insert here once left the
  // dashboard showing ฿0.00 while everything "passed".
  if (!(await has("expenses", "expense_date"))) {
    console.error("seed verification failed: no expenses this month after insert");
    process.exit(1);
  }
}
