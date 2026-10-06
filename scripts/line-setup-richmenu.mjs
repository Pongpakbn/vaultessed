// One-time setup: creates the LINE Rich Menu (6 buttons), uploads
// its tab image, and sets it as the default menu for all followers.
//
// Run from the repo root (needs .env.local with the LINE creds):
//   node scripts/line-setup-richmenu.mjs         (uploads to LINE)
//   node scripts/line-setup-richmenu.mjs --dry   (preview PNG only)
//
// Layout (2500×1686 — 6 equal tap zones, 3×2):
//   ┌────────────┬────────────┬────────────┐
//   │ เพิ่มรายจ่าย │ เพิ่มรายรับ  │ สรุปเดือนนี้  │
//   ├────────────┼────────────┼────────────┤
//   │ บิลใกล้จะถึง │ สลิปรอตรวจ  │ ตั้งค่า      │
//   └────────────┴────────────┴────────────┘
// Postback data is short and carries nothing sensitive (menu:<action>);
// สรุปเดือนนี้ and ตั้งค่า are plain URIs into the web app.
//
// Each tile is one of the mascot illustrations in scripts/assets/richmenu/
// (label baked into the art), placed on a soft mint canvas.

import { createCanvas, loadImage } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.loadEnvFile(".env.local");

const CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:4000")
  .trim()
  .replace(/\/+$/, "");

if (!CHANNEL_ACCESS_TOKEN) {
  console.error("LINE_CHANNEL_ACCESS_TOKEN is not set in .env.local");
  process.exit(1);
}

// ---------- Menu definition ----------

const W = 2500;
const H = 1686;

const C = {
  bgTop: "#edf6f1",
  bgBottom: "#e3efe8",
};

// `label` is only used as the postback displayText — the visible text
// is part of each illustration.
const TILES = [
  {
    label: "เพิ่มรายจ่าย",
    image: "add-expense.png",
    action: { type: "postback", data: "menu:add_expense" },
  },
  {
    label: "เพิ่มรายรับ",
    image: "add-income.png",
    action: { type: "postback", data: "menu:add_income" },
  },
  {
    label: "สรุปเดือนนี้",
    image: "summary.png",
    action: { type: "uri", uri: APP_URL },
  },
  {
    label: "บิลใกล้จะถึง",
    image: "bills.png",
    action: { type: "postback", data: "menu:upcoming_bills" },
  },
  {
    label: "สลิปรอตรวจ",
    image: "slips.png",
    action: { type: "postback", data: "menu:pending" },
  },
  {
    label: "ตั้งค่า",
    image: "settings.png",
    action: { type: "uri", uri: `${APP_URL}/settings` },
  },
];

async function drawMenuImage() {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const art = await Promise.all(
    TILES.map((tile) =>
      loadImage(new URL(`./assets/richmenu/${tile.image}`, import.meta.url))
    )
  );

  // Mint canvas with a soft vertical gradient + a barely-there dot grid.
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

  TILES.forEach((_, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = col * tileW;
    const y = row * tileH;

    // Square art, contained in the tile and centered; the transparent
    // margin around each sticker doubles as the gutter between tiles.
    const side = Math.min(tileW, tileH) - 12;
    ctx.drawImage(
      art[index],
      x + (tileW - side) / 2,
      y + (tileH - side) / 2,
      side,
      side
    );
  });

  return canvas.encode("jpeg", 88);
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
  const imagePath = join(tmpdir(), "line-richmenu.jpg");
  writeFileSync(imagePath, png);
  console.log(`   saved preview: ${imagePath} (${png.length} bytes)`);

  if (dryRun) {
    console.log("dry run — skipping LINE API calls");
    return;
  }

  // LINE rejects menu images over 1 MB.
  if (png.length > 1024 * 1024) {
    throw new Error(`menu image is ${png.length} bytes — LINE's limit is 1 MB`);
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
      headers: { "Content-Type": "image/jpeg" },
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
