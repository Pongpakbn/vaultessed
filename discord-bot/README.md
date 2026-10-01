# Finance Dashboard — Discord Bot (MVP)

บอท Discord สำหรับบันทึก **รายจ่ายและรายรับ** ด้วย structured input ผ่าน slash command `/expense` และ `/income`

**รอบปัจจุบัน = บันทึกจริง + รับรูปสลิป (ยังไม่ OCR)**: สองคำสั่ง validate ด้วยกฎเดียวกับเว็บ →
ค้นบัญชีจาก `profiles.discord_user_id` → **insert ผ่าน shared write path** (source=`discord_text`)
→ ขึ้นบนเว็บทันที · ส่งรูปสลิป (JPG/PNG/WEBP ≤ 10MB) ในเซิร์ฟเวอร์ได้ — ระบบรับรูปและตอบกลับ
แบบ private แต่ **ยังไม่อ่านข้อมูล ไม่บันทึกอะไร ไม่เก็บรูป/URL ถาวร**

## สถาปัตยกรรม — แชร์ business logic กับเว็บ ไม่ copy

```
finance-dashboard/
├── src/                            ← เว็บ Next.js (ไม่กระทบ)
│   ├── lib/data/expenses-core.ts   ← write path เดียว: validate + map + insert
│   │                                  (inject Supabase client + user_id ที่ได้จาก identity ที่เชื่อถือได้)
│   └── lib/constants.ts            ← CATEGORIES ชุดเดียวกัน
└── discord-bot/                    ← โปรเซสแยกจากเว็บ (workspace นี้)
    └── src/services/
        ├─ expense-service.ts  createExpenseFromDiscord(…)
        │    └─ validate → หาบัญชี → insertExpenseRow ของ expenses-core
        └─ income-service.ts   createIncomeFromDiscord(…)
             └─ validate → หาบัญชี → insertIncomeRow ของ incomes-core
                (ท่อนเดียวกับเว็บเป๊ะ ทั้งสองอัน — id มาจาก interaction เท่านั้น)
```

- tsconfig ของ bot มี alias `@shared/*` → `../src/*` (tsx และ vitest ใช้ alias เดียวกัน)
  จึง compile ไฟล์ของเว็บตรง ๆ ได้ โดยเว็บไม่ต้องแพ็กเก็ตอะไรเพิ่ม
- command handler ไม่แตะฐานข้อมูลโดยตรง — เรียก service เท่านั้น
  (env บังคับเฉพาะตัวแปร Discord — แต่ /expense ต้องมี Supabase env)
- bot ใช้ `SUPABASE_SERVICE_ROLE_KEY` (bypass RLS) เฉพาะในโปรเซส server-side
  นี้ และ user_id มาจาก account link เท่านั้น ไม่มีทางถูกส่งมาจากผู้ใช้

## 1) สร้าง Discord Application

1. ไปที่ <https://discord.com/developers/applications> → **New Application**
2. แท็บ **Bot** → **Reset Token** → เก็บ token เป็น `DISCORD_BOT_TOKEN` (ห้าม commit)
3. แท็บ **General Information** → ค่า **Application ID** = `DISCORD_CLIENT_ID`
4. แท็บ **Bot** → *Privileged Gateway Intents* → เปิด **MESSAGE CONTENT INTENT**
   (จำเป็นสำหรับรับรูปสลิป — Discord จะล้างข้อมูล `attachments` ในข้อความที่ไม่
   mention บอทถ้าไม่เปิด; บอทอ่านเฉพาะ metadata ของไฟล์ ไม่อ่านข้อความ)
   ⚠️ ต้องเปิดก่อนรันบอท ไม่งั้น login จะ fail ("disallowed intents") ทันที
5. เชิญบอทเข้าเซิร์ฟเวอร์ทดสอบ — แท็บ **Installation** หรือใช้ URL นี้:
   ```
   https://discord.com/oauth2/authorize?client_id=<DISCORD_CLIENT_ID>&scope=bot%20applications.commands&permissions=2048
   ```
   (`permissions=2048` = Send Messages — สำหรับตอบ interaction)
6. เปิด **Developer Mode** ใน Discord (User Settings → Advanced) แล้ว
   คลิกขวาที่เซิร์ฟเวอร์ → **Copy Server ID** = `DISCORD_GUILD_ID`

## 2) เชื่อมบัญชี Discord กับ Dashboard (ผ่านหน้าเว็บ)

เข้าเว็บ Dashboard → **Settings > Integrations** → กด **เชื่อมต่อ Discord**
(OAuth2 scope แค่ `identify`) — ระบบบันทึก Discord User ID ลง
`profiles.discord_user_id` ให้อัตโนมัติ

หนึ่ง Discord account เชื่อมได้กับบัญชีเดียว (unique index บังคับอยู่แล้ว —
Discord ที่ถูกใช้ไปแล้วจะ link ไม่ได้จนกว่าเจ้าของเดิมจะยกเลิก)
ถ้ายังไม่เชื่อมแล้วใช้ `/expense` บอทจะตอบ ephemeral ว่า
"ยังไม่ได้เชื่อมบัญชี Discord กับเว็บ / กรุณาไปที่ Dashboard > Settings > Integrations"

## 3) Environment

```bash
cd discord-bot
cp .env.example .env   # แล้วกรอกค่าทั้งหมด
```

| ตัวแปร | ที่มา | สถานะรอบนี้ |
|---|---|---|
| `DISCORD_BOT_TOKEN` | Discord → Bot → Reset Token | บังคับ |
| `DISCORD_CLIENT_ID` | Discord → General Information → Application ID | บังคับ |
| `DISCORD_GUILD_ID` | Developer Mode → Copy Server ID | บังคับ |
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL | บังคับ (ค้นบัญชีจาก account link) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → service role/secret key | บังคับ (ค้นบัญชีจาก account link) |

⚠️ `SUPABASE_SERVICE_ROLE_KEY` bypass RLS — ใช้เฉพาะในโปรเซสบอท (server-side)
ห้ามใส่ใน frontend/เว็บ และห้าม commit `.env`

## 4) สั่งรัน

```bash
npm install

npm run register   # ลงทะเบียน /expense เป็น guild command (รันเมื่อนิยามเปลี่ยน)
npm run dev        # รันบอท (tsx watch)

npm run build      # ตรวจ typecheck (tsc --noEmit) — รันไฟล์จริงด้วย tsx
npm start          # รันบอทโหมด production
npm run typecheck  # tsc --noEmit
npm test           # vitest run
```

การ register เป็น **PUT (full sync)** — รันซ้ำกี่ครั้งก็ไม่เกิดคำสั่งซ้ำ
และการ start บอท **ไม่ register** ให้อัตโนมัติ (ป้องกันการสร้างซ้ำ)

## 5) รูปสลิป (รับรูปอย่างเดียว — ยังไม่ OCR)

ส่งรูป (attach ไฟล์) ในเซิร์ฟเวอร์ได้เลย ไม่ต้องพิมพ์อะไรเพิ่ม:

| สิ่งที่ส่ง | การตอบกลับ (ส่วนตัว) |
|---|---|
| JPG / PNG / WEBP ≤ 10MB | "ได้รับรูปสลิปแล้ว ตอนนี้ระบบยังอยู่ในขั้นเตรียมอ่านข้อมูล" |
| PDF / วิดีโอ / ไฟล์อื่น / ไม่มี content type | "กรุณาส่งเป็น JPG, PNG หรือ WEBP ขนาดไม่เกิน 10 MB" |
| Discord ที่ยังไม่ได้เชื่อมบัญชี | "กรุณาเชื่อม Discord กับ Dashboard ก่อน" (**ไม่ดาวน์โหลดรูป**) |
| ดาวน์โหลดพลาด (URL หมดอายุ / timeout) | "ไม่สามารถรับรูปได้ กรุณาลองใหม่" |
| หลายรูปในข้อความเดียว | ตรวจทีละรูป สรุปรวมในข้อความเดียว |

- ตอบกลับทาง **DM** เป็นหลัก (ข้อความธรรมดาไม่มี ephemeral) — ถ้า user ปิด DM
  จะตอบสั้น ๆ ใน channel แล้วลบอัตโนมัติใน 10 วินาที (ข้อความไม่มีข้อมูลการเงิน)
- ส่งใน **DM กับบอท** → เงียบ (by design — ไม่ขอ intent ฝั่ง DM)
- ข้อความ text ธรรมดา / channel อื่น / เซิร์ฟเวอร์อื่น → เงียบ

**ความเป็นส่วนตัว:** รูปถูกดาวน์โหลดเข้า memory ชั่วคราว ตรวจสอบ แล้วปล่อยทิ้ง —
ไม่เขียนลง disk, ไม่บันทึก URL ลง database, ไม่ log URL หรือ binary
(log เฉพาะ content-type / ขนาด / ชนิด error), ไม่ส่งรูปกลับช่องสาธารณะ
user id มาจาก `message.author.id` ของ event เท่านั้น

## 6) ทดสอบ /expense และ /income

```
/expense amount:120 category:อาหาร merchant:ร้านกาแฟ note:ลาเต้
/income amount:45000 type:เงินเดือน note:เงินเดือนเดือนแรก
```

- ตอบกลับแบบ **ephemeral** (เห็นเฉพาะเจ้าของ แม้พิมพ์ใน channel สาธารณะ)
  ว่า "บันทึกรายจ่ายแล้ว" / "บันทึกรายรับแล้ว" พร้อมฟิลด์ครบ —
  **รายการขึ้นบนเว็บทันที** (/expenses, /incomes, Dashboard)
- **ยังไม่เชื่อมบัญชี** → "ยังไม่ได้เชื่อมบัญชี Discord กับ Dashboard /
  กรุณาไปที่ Dashboard > Settings > Integrations" และไม่บันทึกอะไร
- ไม่ระบุ `date` → ใช้วันนี้ตามเวลาไทย (Asia/Bangkok)
- `category` เลือกจาก dropdown 9 หมวด · `type` เลือกจาก dropdown 6 ประเภท
  (เงินเดือน/โบนัส/ฟรีแลนซ์/ขายของ/ดอกเบี้ย-เงินปันผล/อื่น ๆ) เดียวกับเว็บ
- validation: `0 < amount ≤ 10,000,000`, วันที่ต้องเป็น `YYYY-MM-DD` จริง,
  merchant ≤ 100 ตัวอักษร, note ≤ 200

## Security notes

- ใช้ได้เฉพาะใน `DISCORD_GUILD_ID` ที่ config ไว้ และเฉพาะ guild (ไม่รับใน DM)
- ตอบทุกอย่างแบบ ephemeral — ข้อมูลการเงินไม่หลุดไป channel สาธารณะ
- ไม่ log token และไม่ log ข้อมูลการเงินเกินความจำเป็น (log เฉพาะ interaction id / error)
- รูปสลิป: log เฉพาะ content-type / ขนาด / ชนิด error — ไม่ log URL (มี signed params)
  ไม่ log binary ไม่เก็บรูปถาวร และไม่บันทึก URL ลง database
- กัน duplicate interaction ด้วย in-memory guard (TTL 15 นาที)
- `user_id` มาจาก account link เท่านั้น — ผู้ใช้ส่งเองไม่ได้ทุกช่องทาง
