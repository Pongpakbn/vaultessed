// One-time setup: creates the LINE Rich Menu (6 buttons), uploads
// its tab image, and sets it as the default menu for all followers.
//
// Run from the repo root (needs .env.local with the LINE creds):
//   node scripts/line-setup-richmenu.mjs         (uploads to LINE)
//   node scripts/line-setup-richmenu.mjs --dry   (preview PNG only)
//
// Layout (2500×1686 — 6 equal tap zones, 3×2):
//   ┌────────────┬────────────┬────────────┐
//   │ เพิ่มรายจ่าย │ สรุปเดือนนี้ │ เปิด Dashboard│
//   ├────────────┼────────────┼────────────┤
//   │ เพิ่มรายรับ  │ บิลใกละถึง  │ ช่วยเหลือ   │
//   └────────────┴────────────┴────────────┘
// Postback data is short and carries nothing sensitive (menu:<action>);
// the Dashboard button is a plain URI to NEXT_PUBLIC_APP_URL.
//
// Visual language mirrors src/styles/tokens.css so the chat menu and
// the web app read as one product: slate-50 canvas with the app's
// faint grid motif, white cards with soft elevation, semantic
// soft/strong icon chips, and an indigo hero card (the app's
// "emphasis" elevation) on the primary action, เพิ่มรายจ่าย.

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

// Palette per the approved reference design: soft mint canvas, white
// cards, vivid rounded-square chips with white glyphs, centered bold
// labels. Chip colors are the menu's own (not the app token set) —
// they follow the reference's saturated semantic rainbow.
const C = {
  bg: "#e9f5ee",
  surface: "#ffffff",
  text: "#0f172a",
};

const TILES = [
  {
    label: "เพิ่มรายจ่าย",
    glyph: "receipt",
    chip: "#f97316",
    action: { type: "postback", data: "menu:add_expense" },
  },
  {
    label: "สรุปเดือนนี้",
    glyph: "chart",
    chip: "#8b5cf6",
    action: { type: "postback", data: "menu:monthly_summary" },
  },
  {
    label: "เปิด Dashboard",
    glyph: "laptop",
    chip: "#ec4899",
    action: { type: "uri", uri: `${APP_URL}/expenses` },
  },
  {
    label: "เพิ่มรายรับ",
    glyph: "moneyBag",
    chip: "#22c55e",
    action: { type: "postback", data: "menu:add_income" },
  },
  {
    label: "บิลใกละถึง",
    glyph: "bell",
    chip: "#3b82f6",
    action: { type: "postback", data: "menu:upcoming_bills" },
  },
  {
    label: "ช่วยเหลือ",
    glyph: "help",
    chip: "#14b8a6",
    action: { type: "postback", data: "menu:help" },
  },
];

// White glyphs on vivid chips, drawn in a ±65 box around the chip
// center so every icon shares one visual weight. ctx is pre-translated
// with stroke/fill already set to white.
const GLYPHS = {
  receipt(ctx) {
    ctx.beginPath();
    ctx.moveTo(-42, -58);
    ctx.lineTo(42, -58);
    ctx.lineTo(42, 38);
    ctx.lineTo(21, 52); // zigzag tear edge
    ctx.lineTo(0, 38);
    ctx.lineTo(-21, 52);
    ctx.lineTo(-42, 38);
    ctx.closePath();
    ctx.stroke();
    for (const y of [-30, -8, 14]) {
      ctx.beginPath();
      ctx.moveTo(-20, y);
      ctx.lineTo(y === 14 ? 4 : 20, y); // last line shorter
      ctx.stroke();
    }
  },
  chart(ctx) {
    const bars = [
      { x: -66, h: 58 },
      { x: -8, h: 96 },
      { x: 50, h: 134 },
    ];
    for (const { x, h } of bars) {
      ctx.beginPath();
      ctx.roundRect(x, 46 - h, 40, h, 12);
      ctx.fill();
    }
  },
  laptop(ctx) {
    ctx.beginPath();
    ctx.roundRect(-50, -52, 100, 76, 10); // screen
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-68, 40); // keyboard base
    ctx.lineTo(68, 40);
    ctx.stroke();
  },
  moneyBag(ctx, font) {
    ctx.beginPath();
    ctx.moveTo(-20, -46);
    ctx.bezierCurveTo(-56, -22, -62, 16, -46, 40);
    ctx.bezierCurveTo(-24, 60, 24, 60, 46, 40);
    ctx.bezierCurveTo(62, 16, 56, -22, 20, -46);
    ctx.closePath(); // bag body
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, -46);
    ctx.lineTo(22, -46);
    ctx.moveTo(-14, -62); // gathered neck
    ctx.lineTo(14, -62);
    ctx.stroke();
    ctx.font = `bold 76px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("฿", 0, 8);
  },
  bell(ctx) {
    ctx.beginPath();
    ctx.arc(0, -12, 46, Math.PI, 0); // dome
    ctx.moveTo(-46, -12);
    ctx.lineTo(-46, 26);
    ctx.moveTo(46, -12);
    ctx.lineTo(46, 26);
    ctx.moveTo(-46, 26);
    ctx.quadraticCurveTo(-52, 40, -64, 44);
    ctx.moveTo(46, 26);
    ctx.quadraticCurveTo(52, 40, 64, 44);
    ctx.moveTo(-64, 44);
    ctx.lineTo(64, 44);
    ctx.moveTo(0, -58);
    ctx.lineTo(0, -70);
    ctx.stroke();
    ctx.beginPath(); // clapper
    ctx.arc(0, 58, 10, 0, Math.PI * 2);
    ctx.fill();
  },
  help(ctx, font) {
    ctx.font = `bold 132px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", 0, 6);
  },
};

async function drawMenuImage() {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const font = fontRegistered ? "MenuFont" : "sans-serif";

  // Mint canvas, flat like the reference.
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  const tileW = W / 3;
  const tileH = H / 2;

  TILES.forEach((tile, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const pad = 26;
    const x = col * tileW + pad;
    const y = row * tileH + pad;
    const w = tileW - pad * 2;
    const h = tileH - pad * 2;
    const midX = x + w / 2;

    // Card — white with a soft shadow.
    ctx.save();
    ctx.fillStyle = C.surface;
    ctx.shadowColor = "rgba(15, 23, 42, 0.10)";
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 56);
    ctx.fill();
    ctx.restore();

    // Vivid chip (230×230) top-center with the white glyph.
    const chip = 230;
    const chipY = y + 168;
    ctx.fillStyle = tile.chip;
    ctx.beginPath();
    ctx.roundRect(midX - chip / 2, chipY, chip, chip, 64);
    ctx.fill();

    ctx.save();
    ctx.translate(midX, chipY + chip / 2);
    ctx.strokeStyle = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    GLYPHS[tile.glyph](ctx, font);
    ctx.restore();

    // Centered bold label under the chip.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.text;
    ctx.font = `bold 96px ${font}`;
    ctx.fillText(tile.label, midX, y + 560, w - 90);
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
