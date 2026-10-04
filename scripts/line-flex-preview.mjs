// Pushes a preview of the redesigned Flex reply cards to the linked
// LINE account, so the design can be reviewed on a real phone before
// the webhook ever sends one. Uses the Push API — each run costs
// message-quota, so it is opt-in and takes exactly 1 push for all
// three cards.
//
//   node scripts/line-flex-preview.mjs          (push to LINE)
//   node scripts/line-flex-preview.mjs --dry    (write JSON only)
//
// The builders are TypeScript with @/ aliases, so bundle first:
//   npx esbuild scripts/line-flex-preview.mjs --bundle --platform=node \
//     --alias:@=./src --outfile=%TEMP%/flex-preview.mjs
//   node %TEMP%/flex-preview.mjs
//
// Reads .env.local; resolves the recipient from profiles.line_user_id
// (the FIRST linked account — on a personal install that is you).

import { writeFileSync } from "node:fs";
import { expenseSavedMessage } from "../src/lib/line/messages.ts";

const DRY = process.argv.includes("--dry");

process.loadEnvFile(".env.local");

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;

if (!BASE || !SERVICE || !TOKEN) {
  console.error("need NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / LINE_CHANNEL_ACCESS_TOKEN in .env.local");
  process.exit(1);
}

const headers = {
  apikey: SERVICE,
  Authorization: `Bearer ${SERVICE}`,
};
const profile = await (
  await fetch(`${BASE}/rest/v1/profiles?select=id,line_user_id&line_user_id=not.is.null&limit=1`, { headers })
).json();
if (!profile.length) {
  console.error("no linked LINE account found in profiles");
  process.exit(1);
}
const to = profile[0].line_user_id;
console.log("sending preview to LINE user:", to.slice(0, 8) + "…");

const messages = [
  expenseSavedMessage({
    id: "22222222-2222-2222-2222-222222222222",
    userId: "preview",
    amount: 185,
    merchantName: "ร้านกาแฟอร่อยมาก",
    expenseDate: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
    category: "อาหาร",
    paymentMethod: "พร้อมเพย์",
    source: "line_text",
    status: "confirmed",
    note: null,
    aiConfidence: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }, "https://vaultessed.vercel.app"),
];

// Dump the JSON for eyeballing/preview tools before pushing.
writeFileSync(".flex-preview.json", JSON.stringify(messages, null, 2));
if (DRY) {
  console.log("dry run — cards written to .flex-preview.json, nothing sent");
  process.exit(0);
}

const response = await fetch("https://api.line.me/v2/bot/message/push", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ to, messages }),
});
if (!response.ok) {
  console.error("push failed:", response.status, await response.text());
  process.exit(1);
}
console.log("✅ pushed hero-card preview (saved expense with illustration)");
