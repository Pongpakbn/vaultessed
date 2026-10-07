import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const USER_ID = "10efbab2-6c4f-431b-b67c-a627506c4c3f";
const LINE_ID = `Uverify${randomUUID().replace(/-/g, "").slice(0, 26)}`;
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let failed = false;
const assert = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) failed = true; };

const { data: profile } = await db.from("profiles").select("line_user_id").eq("id", USER_ID).single();
const { data: bills } = await db.from("recurring_bills").select("id, name, due_day, last_paid_due_date").eq("user_id", USER_ID).eq("is_active", true).order("name").limit(1);
const bill = bills[0];
const due = "2026-10-20";
// Compare ids, not timestamps: this machine's clock and the database's differ.
const billPayIds = async () => (await db.from("expenses").select("id").eq("user_id", USER_ID).like("note", "จ่ายบิลประจำ%")).data.map((r) => r.id);
const existing = new Set(await billPayIds());
const newIds = async () => (await billPayIds()).filter((id) => !existing.has(id));

async function postback(data) {
  const body = JSON.stringify({
    destination: "Udest",
    events: [{
      type: "postback", mode: "active", timestamp: Date.now(),
      webhookEventId: `01VERIFY${randomUUID().replace(/-/g, "").toUpperCase()}`,
      deliveryContext: { isRedelivery: false },
      replyToken: randomUUID().replace(/-/g, ""),
      source: { type: "user", userId: LINE_ID },
      postback: { data },
    }],
  });
  const signature = createHmac("sha256", process.env.LINE_CHANNEL_SECRET).update(body, "utf8").digest("base64");
  const res = await fetch("http://localhost:4000/api/line/webhook", {
    method: "POST", headers: { "content-type": "application/json", "x-line-signature": signature }, body,
  });
  await new Promise((r) => setTimeout(r, 6000)); // after() work
  return res.status;
}

try {
  if (profile.line_user_id) throw new Error("verify account already has a LINE link; not touching it");
  await db.from("recurring_bills").update({ last_paid_due_date: null }).eq("id", bill.id);
  await db.from("profiles").update({ line_user_id: LINE_ID }).eq("id", USER_ID);

  const data = `bill:pay:${bill.id}:${due}`;
  assert((await postback(data)) === 200, "signed postback accepted");
  const { data: paid } = await db.from("expenses").select("source, status, note, amount").in("id", await newIds());
  assert(paid.length === 1 && paid[0].source === "line_text" && paid[0].status === "confirmed", `LINE tap recorded one line_text expense (${JSON.stringify(paid)})`);
  const { data: after } = await db.from("recurring_bills").select("last_paid_due_date").eq("id", bill.id).single();
  assert(after.last_paid_due_date === due, `bill marked paid through ${after.last_paid_due_date}`);

  await postback(data);
  assert((await newIds()).length === 1, "second tap on the same occurrence records nothing");
} catch (e) { console.error("FAILED:", e.message); failed = true; }
finally {
  const created = await newIds();
  if (created.length) await db.from("expenses").delete().in("id", created);
  await db.from("recurring_bills").update({ last_paid_due_date: bill.last_paid_due_date }).eq("id", bill.id);
  await db.from("profiles").update({ line_user_id: profile.line_user_id }).eq("id", USER_ID);
}
process.exit(failed ? 1 : 0);
