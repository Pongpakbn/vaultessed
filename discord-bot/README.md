# Finance Dashboard — Discord Bot (MVP)

บอท Discord สำหรับบันทึก **รายจ่ายและรายรับ** ด้วย structured input ผ่าน slash command `/expense` และ `/income`

**รอบปัจจุบัน = บันทึกจริง + OCR สลิปเป็นรายการ "รอตรวจสอบ"**: สองคำสั่ง validate ด้วยกฎเดียวกับเว็บ →
ค้นบัญชีจาก `profiles.discord_user_id` → **insert ผ่าน shared write path** (source=`discord_text`)
→ ขึ้นบนเว็บทันที · ส่งรูปสลิป (JPG/PNG/WEBP ≤ 10MB) → **OCR (Gemini) อ่านยอด/ร้าน/วันที่ →
สร้างรายการ pending (source=`discord_receipt`) รอยืนยันบนเว็บ** — บอทไม่เคยยืนยันรายการเอง
ไม่เก็บรูป/URL ถาวร (รูปอยู่ใน memory ชั่วคราวแล้วปล่อย)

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
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey (ฟรี ~250 ครั้ง/วัน) | บังคับสำหรับ OCR สลิป (ไม่ใส่ → บอททำงานทุกอย่างยกเว้นอ่านสลิป) |
| `GEMINI_MODEL` | optional — default `gemini-flash-latest` | ไม่บังคับ |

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

## 5) รูปสลิป — OCR สร้างรายการ "รอตรวจสอบ"

ส่งรูป (attach ไฟล์) ในเซิร์ฟเวอร์ได้เลย ไม่ต้องพิมพ์อะไรเพิ่ม:

| สิ่งที่ส่ง | การตอบกลับ (ส่วนตัว) + ผลลัพธ์ |
|---|---|
| สลิปอ่านได้ (JPG/PNG/WEBP ≤ 10MB) | DM: **การ์ดรีวิว** (ร้าน/ยอด/วันที่/หมวด/วิธีชำระ/ความมั่นใจ/สถานะ รอตรวจสอบ) พร้อมปุ่ม **ยืนยัน / แก้ไข / ยกเลิก** → รายการ pending ขึ้น Dashboard |
| อ่านยอดไม่ได้ (เบลอ/ไม่มียอด) | DM: "อ่านจำนวนเงินจากสลิปไม่ได้ กรุณาใช้ /expense เพื่อกรอกข้อมูลเอง" — **ไม่สร้างรายการ** |
| PDF / วิดีโอ / ไฟล์อื่น / ไม่มี content type | DM: "กรุณาส่งเป็น JPG, PNG หรือ WEBP ขนาดไม่เกิน 10 MB" |
| Discord ที่ยังไม่ได้เชื่อมบัญชี | DM: "กรุณาเชื่อม Discord กับ Dashboard ก่อน" (**ไม่ดาวน์โหลด/ไม่เรียก OCR**) |
| OCR/ดาวน์โหลดพลาด | DM: "ไม่สามารถรับรูปได้ กรุณาลองใหม่" |
| หลายรูปในข้อความเดียว | ทำทีละรูป — สลิปที่สำเร็จได้การ์ดรีวิวของตัวเอง ส่วนเคสมีปัญหารวมเป็นข้อความเดียว |

### ปุ่มยืนยัน / แก้ไข / ยกเลิก (ใน DM)

- **ยืนยัน** → status `pending → confirmed` (การ์ดเปลี่ยนเป็น "บันทึกรายจ่ายแล้ว"
  ปุ่มหาย กดซ้ำไม่ได้) — Dashboard เห็นเป็นรายการยืนยันแล้วทันที
- **ยกเลิก** → status `pending → cancelled` **ไม่ลบข้อมูล** (การ์ดแสดง
  "รายการนี้จะไม่ถูกนับใน Dashboard")
- **แก้ไข** → เปิด Modal แก้ยอด/ร้าน/วันที่/หมวด/วิธีชำระ/โน้ต (validate ชุดเดียวกับ
  /expense) → บันทึกแล้ว **ยังเป็น "รอตรวจสอบ"** และปุ่มยืนยันกลับมาให้อีกครั้ง
- ความปลอดภัย: user id มาจาก interaction เท่านั้น → ตรวจ account link →
  ทุก UPDATE กรอง `id` + `user_id` + `status='pending'` (กดซ้ำ/แข่งกันกด/คนอื่นกด
  = ไม่มีผล คนอื่นเห็นแค่ "ไม่พบรายการนี้") · ถ้าปิดรับ DM การ์ดเงินจะไม่หลุดไป
  channel สาธารณะ — ระบบโพสต์แค่โน้ตชี้ไปยืนยันบนเว็บ

**กฎการอ่าน (ห้ามเดา):** field ที่ไม่เห็นชัด = null · วันที่ไม่ใช่ YYYY-MM-DD จริง → ใช้วันปัจจุบัน
(เวลาไทย) · หมวดไม่อยู่ใน list เดียวกับเว็บ → "อื่น ๆ" · ยอด ≤ 0 → ไม่สร้างรายการ
· validation ทำซ้ำฝั่ง server ทุก field แม้ provider ตอบมั่ว

**การยืนยัน:** รายการถูกสร้างเป็น **pending เท่านั้น** (source=`discord_receipt`, note=
"สร้างจากสลิป รอการยืนยัน", เก็บ `ai_confidence`) — ยืนยัน/ยกเลิกทำบนเว็บ
(Dashboard → รายการ pending) บอทไม่มีปุ่มยืนยันในรอบนี้

**Provider:** Gemini อยู่หลัง interface เดียว (`src/services/receipt-ocr.ts`) —
สลับ provider ภายหลังได้โดยไม่แตะ business logic · timeout 30 วิ + retry 1 ครั้ง ·
บังคับ JSON + validate schema ทุกครั้ง

- ตอบกลับทาง **DM** เป็นหลัก — ถ้า user ปิด DM จะตอบสั้น ๆ ใน channel แล้วลบอัตโนมัติ 10 วินาที
- ส่งใน **DM กับบอท** → เงียบ (by design) · ข้อความ text ธรรมดา / เซิร์ฟเวอร์อื่น → เงียบ

**ความเป็นส่วนตัว:** รูปอยู่ใน memory ชั่วคราว ส่งให้ Google ครั้งเดียวต่อการอ่านแล้วปล่อยทิ้ง —
ไม่เขียนลง disk, ไม่บันทึก URL ลง database, ไม่ log URL/binary/key
(log เฉพาะ content-type / ขนาด / ชนิด error) · ⚠️ ฟรี tier ของ Google อาจใช้เนื้อหาที่ส่ง
เพื่อปรับปรุงบริการ (ไม่มีตัวเลือกปิดบนฟรี tier) — ถ้ารูปสลิปอ่อนไหวพิเศษ ใช้ /expense แทน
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
