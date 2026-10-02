# Deploy บอท Discord ขึ้น Production

คู่มือสำหรับ deploy บอทเป็น **long-running process** (⚠️ ห้ามใช้ serverless
function เป็นตัวหลัก — Discord Gateway ต้องเปิด connection ค้างไว้ตลอด)

## 1) ติดตั้ง

```bash
cd discord-bot
npm ci          # ติดตั้งตาม package-lock ทุกครั้ง (ปลอดภัยกว่า npm install)
```

Node.js ≥ 20.12 (ใช้ `process.loadEnvFile` + built-in fetch)

## 2) Environment variables

```bash
cp .env.example .env   # แล้วกรอกค่า
```

| ตัวแปร | ที่มา | หมายเหตุ |
|---|---|---|
| `NODE_ENV` | ตั้งเป็น `production` บน platform | เปิด strict env validation |
| `DISCORD_BOT_TOKEN` | Discord → Bot → Reset Token | บังคับ |
| `DISCORD_CLIENT_ID` | Discord → General Information | บังคับ |
| `DISCORD_GUILD_ID` | Developer Mode → Copy Server ID | บังคับ (บอทใช้ได้ guild เดียว) |
| `SUPABASE_URL` | Supabase → Settings → API | บังคับ (production) |
| `SUPABASE_SERVICE_ROLE_KEY` | ที่เดียวกัน | บังคับ (production) — bypass RLS ใช้เฉพาะในโปรเซสนี้ |
| `OCR_PROVIDER` | ค่า `gemini` | provider เดียวที่มีตอนนี้ |
| `OCR_API_KEY` | https://aistudio.google.com/apikey | บังคับ (production) — `GEMINI_API_KEY` ยังใช้ได้แบบ alias |
| `GEMINI_MODEL` | optional | default `gemini-3.5-flash` (pin ไว้ — อย่าใช้ alias `-latest` เพราะเคยชี้ไปโมเดลล่ม 503) |
| `APP_TIMEZONE` | default `Asia/Bangkok` | เวอร์ชันนี้รองรับอันเดียว — ใส่อื่นจะโดนเตือนตอน startup |

**ตรวจ env ตอน startup:** ถ้าขาดตัวแปร บอทจะ log ชื่อตัวแปรที่ขาย
(`{"event":"startup_failed","missing":[...]}`) **ไม่แสดงค่าจริง** แล้ว exit 1 —
ในโหมด development จะเป็นแค่ warning

ครั้งแรกของแต่ละเครื่อง ต้องเปิด **MESSAGE CONTENT INTENT** ใน
Discord Developer Portal → Bot → Privileged Gateway Intents ด้วย

## 3) Register commands (ครั้งเดียว / เมื่อนิยามเปลี่ยน)

```bash
npm run register
```

PUT full-sync — รันซ้ำไม่เกิดคำสั่งซ้ำ · การ start บอทจะ **ไม่** register เอง

## 4) Run

```bash
# development (hot reload)
npm run dev

# production
npm run build   # tsc --noEmit — ตรวจ type ก่อนจริงจัง
NODE_ENV=production npm run start
```

แนะนำรันใต้ process manager ที่ restart อัตโนมัติ (systemd
`Restart=always` / Docker `restart: unless-stopped` / PM2) — บอททน
network glitch เองได้ (auto-reconnect + resume) แต่ restart policy ช่วย
เคส process crash

## 5) Logs (structured JSON)

ทุกบรรทัดเป็น JSON บน stdout (ปกติ) / stderr (failure):

```json
{"event":"bot_ready","timestamp":"..."}
{"event":"command_received","interactionId":"...","command":"expense","userId":"..."}
{"event":"receipt_received","messageId":"...","attachments":1}
{"event":"ocr_started","messageId":"..."} / ocr_completed (+durationMs) / ocr_failed
{"event":"expense_pending_created","expenseId":"..."}
{"event":"expense_confirmed","expenseId":"...","durationMs":...}
{"event":"gateway_disconnected","code":...} / gateway_resumed
{"event":"shutdown_started","reason":"SIGTERM"} / shutdown_completed
```

ดูแบบเรียลไทม์: `npm run start | tee -a bot.log` หรืออ่านจาก
journalctl / docker logs · เหตุการณ์ครบ: `grep '"event"' ` —
**log มีแต่ id/สถานะ/duration/ชนิด error เท่านั้น ไม่มี token/key/รูป/URL/ยอดเงิน**

## 6) Rotate token / key

1. Discord Portal → Bot → **Reset Token** (token เก่าใช้ไม่ได้ทันที)
2. แก้ `DISCORD_BOT_TOKEN=` ใน `.env`
3. Restart process → เช็ค log `bot_ready`
4. ทำเหมือนกันกับ `OCR_API_KEY` (AI Studio → delete key ตัวเก่า → สร้างใหม่)
   และ `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Settings → API → rotate secret key)

## 7) Rollback

```bash
git log --oneline -- .            # หา commit ก่อนหน้า
git checkout <commit> -- .        # หรือทั้ง repo
npm ci
NODE_ENV=production npm run start
```

DB migrations แยกจากโค้ด (โครงสร้าง `ai_confidence` เพิ่มแบบ additive —
โค้ดเก่าก็ใช้ตารางใหม่ได้) จึง rollback โค้ดโดยไม่ต้อง rollback DB

## 8) ตรวจสอบความปลอดภัยก่อนขึ้น production

- [ ] `.env` อยู่ใน `.gitignore` (`git check-ignore .env`)
- [ ] ไม่มี secret จริงใน source (`grep -rE "eyJ|AIza" src/` ต้องว่าง)
- [ ] `SUPABASE_SERVICE_ROLE_KEY` ไม่ถูก import ไปฝั่งเว็บ (มีแค่ `discord-bot/src/lib/supabase.ts`)
- [ ] สิทธิ์บอทใน guild ต่ำที่สุด: Send Messages (+View Channels) — ไม่มี Admin
- [ ] ข้อมูลการเงินตอบเฉพาะ ephemeral/DM · การ์ดเงินไม่หลุด public channel
- [ ] รูปสลิปอยู่ใน memory ชั่วคราวแล้วปล่อย — ไม่มี URL รูปใน DB (ตาราง expenses
      ไม่มีคอลัมน์เก็บ URL), ไม่เขียน disk
- [ ] RLS ของ Supabase ยังเปิดอยู่ (ทุกตาราง owner-only เหมือนเดิม)
