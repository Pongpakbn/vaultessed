// One-time setup: creates the LINE Rich Menu (6 buttons), uploads
// its tab image, and sets it as the default menu for all followers.
//
// Run from the repo root (needs .env.local with the LINE creds):
//   node scripts/line-setup-richmenu.mjs
//
// Layout (2500×1686, bounds normalized 0..1):
//   ┌────────────┬────────────┬────────────┐
//   │ เพิ่มรายจ่าย │ สรุปเดือนนี้ │ เปิด Dashboard│
//   ├────────────┼────────────┼────────────┤
//   │ เพิ่มรายรับ  │ บิลใกละถึง  │ ช่วยเหลือ   │
//   └────────────┴────────────┴────────────┘
// Postback data is short and carries nothing sensitive (menu:<action>);
// the Dashboard button is a plain URI to NEXT_PUBLIC_APP_URL.

import { GlobalFonts, createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.loadEnvFile(".env.local");

const CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:4000").trim();

if (!CHANNEL_ACCESS_TOKEN) {
  console.error("LINE_CHANNEL_ACCESS_TOKEN is not set in .env.local");
  process.exit(1);
}

// Thai-capable font — register explicitly so rendering does not depend
// on the canvas backend's system-font enumeration.
const FONT_PATHS = [
  "C:/Windows/Fonts/tahoma.ttf",
  "C:/Windows/Fonts/leelawadeeui.ttf",
  "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
];
let fontRegistered = false;
for (const path of FONT_PATHS) {
  try {
    GlobalFonts.registerFromPath(path, "MenuFont");
    fontRegistered = true;
    console.log("font:", path);
    break;
  } catch {
    // try the next candidate
  }
}
if (!fontRegistered) {
  console.warn("no explicit font registered — relying on system fallback");
}

// ---------- Menu definition ----------

const W = 2500;
const H = 1686;

const TILES = [
  { label: "เพิ่มรายจ่าย", sub: "/expense 120 อาหาร", color: "#0ea5a4", action: { type: "postback", data: "menu:add_expense" } },
  { label: "สรุปเดือนนี้", sub: "รายรับ · รายจ่าย · คงเหลือ", color: "#2563eb", action: { type: "postback", data: "menu:monthly_summary" } },
  { label: "เปิด Dashboard", sub: "เว็บดูข้อมูลเต็ม", color: "#7c3aed", action: { type: "uri", uri: `${APP_URL}/expenses` } },
  { label: "เพิ่มรายรับ", sub: "/income 45000 เงินเดือน", color: "#16a34a", action: { type: "postback", data: "menu:add_income" } },
  { label: "บิลใกละถึง", sub: "ภายใน 3 วัน", color: "#d97706", action: { type: "postback", data: "menu:upcoming_bills" } },
  { label: "ช่วยเหลือ", sub: "วิธีใช้ทุกคำสั่ง", color: "#475569", action: { type: "postback", data: "menu:help" } },
];

async function drawMenuImage() {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);

  const tileW = W / 3;
  const tileH = H / 2;

  TILES.forEach((tile, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = col * tileW;
    const y = row * tileH;
    const pad = 28;

    // Card
    ctx.fillStyle = tile.color;
    const r = 48;
    const cx = x + pad;
    const cy = y + pad;
    const cw = tileW - pad * 2;
    const ch = tileH - pad * 2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, r);
    ctx.fill();

    // Label (Thai) — centered
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold 96px ${fontRegistered ? "MenuFont" : "sans-serif"}`;
    ctx.fillText(tile.label, x + tileW / 2, y + tileH / 2 - 60, cw - 80);

    // Sub-line
    ctx.font = `${fontRegistered ? "" : ""}52px ${fontRegistered ? "MenuFont" : "sans-serif"}`;
    ctx.globalAlpha = 0.9;
    ctx.fillText(tile.sub, x + tileW / 2, y + tileH / 2 + 70, cw - 80);
    ctx.globalAlpha = 1;
  });

  return canvas.encode("png");
}


// ---------- LINE API calls ----------

async function lineApi(path, init = {}, host = "https://api.line.me") {
  const response = await fetch(`${host}${path}`, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${CHANNEL_ACCESS_TOKEN}`,
    },
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`LINE API ${path} failed (HTTP ${response.status}) ${text.slice(0, 200)}`);
  }
  return response;
}

async function main() {
  const dryRun = process.argv.includes("--dry");

  console.log("1/4 drawing menu image…");
  const png = await drawMenuImage();
  const imagePath = join(tmpdir(), "line-richmenu.png");
  writeFileSync(imagePath, png);
  console.log(`   saved preview: ${imagePath} (${png.length} bytes)`);

  if (dryRun) {
    console.log("dry run — skipping LINE API calls");
    return;
  }

  console.log("2/4 creating rich menu object…");
  // Bounds are PIXELS inside the 2500×1686 tab (not normalized).
  const tileW = Math.round(W / 3);
  const tileH = Math.round(H / 2);
  const areas = TILES.map((tile, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = col * tileW;
    const width = col === 2 ? W - x : tileW; // last column absorbs rounding
    return {
      bounds: { x, y: row * tileH, width, height: tileH },
      action: {
        type: tile.action.type,
        ...(tile.action.type === "postback"
          ? { data: tile.action.data, displayText: tile.label }
          : { uri: tile.action.uri }),
      },
    };
  });
  const created = await lineApi("/v2/bot/richmenu", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      size: { width: W, height: H },
      selected: false,
      name: "finance-main-menu",
      chatBarText: "เมนูการเงิน",
      areas,
    }),
  });
  const { richMenuId } = await created.json();
  console.log(`   richMenuId: ${richMenuId}`);

  console.log("3/4 uploading tab image…");
  // Content endpoints live on api-data.line.me (api.line.me → 404).
  await lineApi(
    `/v2/bot/richmenu/${richMenuId}/content`,
    {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: png,
    },
    "https://api-data.line.me"
  );

  console.log("4/4 setting as the default menu for all users…");
  // This endpoint insists on an explicit (zero) content length.
  await lineApi(`/v2/bot/user/all/richmenu/${richMenuId}`, {
    method: "POST",
    headers: { "Content-Length": "0" },
  });

  console.log("✅ done — open the LINE chat and tap the menu bar");
}

main().catch((error) => {
  console.error("FAILED:", error instanceof Error ? error.message : error);
  process.exit(1);
});
