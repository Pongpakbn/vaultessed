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

import { GlobalFonts, createCanvas, loadImage } from "@napi-rs/canvas";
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

// Palette per the approved reference design (soft mint canvas, white
// cards, centered labels), tuned for production: ONE solid chip marks
// the primary action (เพิ่มรายจ่าย — emerald, white glyph); every
// other tile uses a pastel chip with a strong same-hue glyph. A
// single accent beats six saturated blocks of equal weight.
const C = {
  bgTop: "#edf6f1",
  bgBottom: "#e3efe8",
  surface: "#ffffff",
  text: "#0f172a",
  sub: "#64748b",
};

const TILES = [
  {
    label: "เพิ่มรายจ่าย",
    // The user-supplied illustration (scripts/assets/add-expense.png)
    // replaces the drawn glyph on the primary tile.
    glyph: "addExpenseImage",
    chip: { solid: "#0e9f6e" },
    action: { type: "postback", data: "menu:add_expense" },
    primary: true,
  },
  {
    label: "สรุปเดือนนี้",
    glyph: "chart",
    chip: { bg: "#eef2ff", ink: "#4f46e5" },
    action: { type: "postback", data: "menu:monthly_summary" },
  },
  {
    label: "เปิด Dashboard",
    glyph: "laptop",
    chip: { bg: "#f1f5f9", ink: "#475569" },
    action: { type: "uri", uri: `${APP_URL}/expenses` },
  },
  {
    label: "เพิ่มรายรับ",
    glyph: "moneyBag",
    chip: { bg: "#e0f2fe", ink: "#0284c7" },
    action: { type: "postback", data: "menu:add_income" },
  },
  {
    label: "บิลใกละถึง",
    glyph: "bell",
    chip: { bg: "#fef3c7", ink: "#d97706" },
    action: { type: "postback", data: "menu:upcoming_bills" },
  },
  {
    label: "สลิปรอตรวจ",
    glyph: "pending",
    chip: { bg: "#ccfbf1", ink: "#0d9488" },
    action: { type: "postback", data: "menu:pending" },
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
    ctx.font = `bold 96px ${font}`;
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
    ctx.beginPath();
    ctx.arc(0, 0, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `bold 96px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", 0, 6);
  },
  // Clipboard with a check — pending receipts awaiting review.
  pending(ctx) {
    ctx.beginPath();
    ctx.roundRect(-48, -62, 96, 124, 12); // board
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-20, -74, 40, 22, 6); // clip
    ctx.stroke();
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.lineTo(-6, 24);
    ctx.lineTo(26, -16);
    ctx.stroke(); // check
  },
};

async function drawMenuImage() {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const font = fontRegistered ? "MenuFont" : "sans-serif";
  const addExpenseArt = await loadImage(
    new URL("./assets/add-expense.png", import.meta.url)
  );

  // Mint canvas with a soft vertical gradient + a barely-there dot
  // grid — depth and texture without competing with the cards.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.bgTop);
  bg.addColorStop(1, C.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(15, 23, 42, 0.028)";
  for (let gy = 40; gy < H; gy += 44) {
    for (let gx = 40 + ((gy / 44) % 2) * 22; gx < W; gx += 44) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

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

    // Primary tile: the user's illustration pasted FULL-BLEED over the
    // whole card, label overlaid on a bottom scrim. Every other tile
    // keeps the white card + pastel chip language.
    if (tile.glyph === "addExpenseImage") {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 64);
      ctx.clip();
      // Cover-fit: scale to fill the tile, center-crop the overflow.
      const scale = Math.max(w / addExpenseArt.width, h / addExpenseArt.height);
      const drawW = addExpenseArt.width * scale;
      const drawH = addExpenseArt.height * scale;
      ctx.drawImage(addExpenseArt, x + (w - drawW) / 2, y + (h - drawH) / 2, drawW, drawH);
      // Bottom scrim so the label always reads.
      const scrim = ctx.createLinearGradient(0, y + h - 300, 0, y + h);
      scrim.addColorStop(0, "rgba(20, 38, 29, 0)");
      scrim.addColorStop(1, "rgba(20, 38, 29, 0.82)");
      ctx.fillStyle = scrim;
      ctx.fillRect(x, y + h - 300, w, 300);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 96px ${font}`;
      ctx.fillText(tile.label, midX, y + h - 110, w - 90);
      ctx.restore();
      return;
    }

    // Card — white, generous radius, wide soft shadow.
    ctx.save();
    ctx.fillStyle = C.surface;
    ctx.shadowColor = "rgba(15, 23, 42, 0.08)";
    ctx.shadowBlur = 52;
    ctx.shadowOffsetY = 20;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 64);
    ctx.fill();
    ctx.restore();

    // Chip: pastel + ink glyph; the menu renders at ~1/6 scale on a
    // phone, so glyphs run bold and oversize here.
    const chip = 230;
    const chipY = y + 160;
    const chipInk = tile.chip.solid ? "#ffffff" : tile.chip.ink;

    ctx.fillStyle = tile.chip.solid ?? tile.chip.bg;
    ctx.beginPath();
    ctx.roundRect(midX - chip / 2, chipY, chip, chip, 72);
    ctx.fill();

    ctx.save();
    ctx.translate(midX, chipY + chip / 2);
    ctx.scale(1.14, 1.14);
    ctx.strokeStyle = chipInk;
    ctx.fillStyle = chipInk;
    ctx.lineWidth = 24;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    GLYPHS[tile.glyph](ctx, font);
    ctx.restore();

    // Centered label.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#334155";
    ctx.font = `bold 94px ${font}`;
    ctx.fillText(tile.label, midX, y + 570, w - 90);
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
