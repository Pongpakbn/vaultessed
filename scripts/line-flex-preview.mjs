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
import {
  pendingListMessage,
} from "../src/lib/line/messages.ts";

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
  pendingListMessage([
    {
      id: "33333333-3333-3333-3333-333333333333",
      userId: "preview",
      amount: 250,
      merchantName: "ร้านข้าวมันไก่",
      expenseDate: "2026-10-01",
      category: "อาหาร",
      paymentMethod: "เงินสด",
      source: "line_receipt",
      status: "pending",
      note: null,
      aiConfidence: 0.88,
      createdAt: "2026-10-01T10:00:00.000Z",
      updatedAt: "2026-10-01T10:00:00.000Z",
    },
    {
      id: "44444444-4444-4444-4444-444444444444",
      userId: "preview",
      amount: 1290,
      merchantName: "คาเฟ่มืดคม",
      expenseDate: "2026-10-02",
      category: "บันเทิง",
      paymentMethod: "บัตร",
      source: "line_receipt",
      status: "pending",
      note: null,
      aiConfidence: 0.75,
      createdAt: "2026-10-02T10:00:00.000Z",
      updatedAt: "2026-10-02T10:00:00.000Z",
    },
  ]),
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
console.log("✅ pushed /pending carousel preview (2 items)");
