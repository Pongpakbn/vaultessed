# Production Deployment & Operations Guide

LINE Messaging API intake — finance dashboard. ห้ามเก็บรูปสลิปถาวร
(รูปอยู่ใน memory ช่วง OCR เท่านั้น), business logic ทั้งหมดอยู่ใน
shared cores เดียวกับ Discord channel.

## 1. Pre-deploy verification (ทำที่เครื่อง local ก่อนทุกครั้ง)

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest run (141+ tests)
npm run build       # next build — ต้องเห็น ƒ /api/line/webhook
```

ตรวจแล้วโดยอัตโนมัติใน CI ก็ได้ — ทั้งสี่อย่างต้องเขียวก่อน deploy

การันตีจากโค้ด (ไม่ต้องทำอะไรเพิ่ม):
- raw body ใช้ตรวจ `x-line-signature` ก่อน parse เสมอ (route อ่าน
  `request.text()` แล้วส่ง raw string ให้ verifier)
- OCR timeout 30s + retry 1 (`OCR_TIMEOUT_MS`) · LINE reply 10s ·
  LINE content download 30s
- ไม่มี local file dependency (ไม่มี `fs` ใน webhook path) ·
  localhost URL มีเฉพาะใน test files · ไม่มี secret ใน source

## 2. Environment variables (production)

ตั้งใน hosting platform (ไม่ต้องสร้าง .env บน server) — รายการ
ครบใน `.env.example`:

| ตัวแปร | หมายเหตุ |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ใช้โปรเจกเดียวกับ local |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public key |
| `SUPABASE_SERVICE_ROLE_KEY` | **server-only** — webhook เขียน DB |
| `LINE_CHANNEL_SECRET` | ตรวจ signature |
| `LINE_CHANNEL_ACCESS_TOKEN` | Reply API |
| `NEXT_PUBLIC_APP_URL` | `https://your-domain.com` (ไม่มี `/` ปิดท้าย) |
| `OCR_API_KEY` | Google AI Studio key |
| `OCR_PROVIDER` | `gemini` |
| `GEMINI_MODEL` | คงไว้ `gemini-3.5-flash` (pinned) |
| `APP_TIMEZONE` | `Asia/Bangkok` (ค่าเดียวที่ implement) |
| `LINE_LOGIN_CHANNEL_ID/SECRET` | สำรองไว้รอบ LINE Login |
| `NODE_ENV` | platform ตั้งเอง = `production` |

กฎ: ตัวไม่มี `NEXT_PUBLIC_` ห้ามถึง browser · ห้าม commit `.env*`
(gitignore ครอบแล้ว ยกเว้น `.env.example`) · ห้าม log ทุก key

การแยก environment: **dev** = `.env.local` (NEXT_PUBLIC_APP_URL=
http://localhost:4000 + tunnel สำหรับ LINE) · **prod** = env ของ
platform ตามตารางข้างบน

## 3. Deploy

### ทางเลือกที่แนะนำ: Vercel (รองรับ `after()` ใน webhook โดยตรง)

1. Push repo ขึ้น GitHub → Vercel → Import Project (Next.js auto-detect)
2. Environment Variables ใส่ครบตารางหัวข้อ 2 (Production)
3. Deploy → ได้ `https://your-domain.com`
4. ต่อ domain เอง (optional)

### ทางเลือกอื่น: Node server / VPS

```bash
npm ci && npm run build && npm start   # port 3000 (ตั้ง PORT ได้)
```
อยู่หลัง reverse proxy ที่เป็น HTTPS (Caddy/Nginx + certbot)

### Discord bot (แยกจากเว็บ ทำเฉพาะถ้ายังใช้ channel นี้)
ดู `discord-bot/DEPLOY.md`

## 4. LINE console (หลัง deploy สำเร็จ)

Production webhook URL:

```
https://your-domain.com/api/line/webhook
```

1. LINE Developers Console → channel → Messaging API → Webhook URL
   ใส่ URL ข้างบน → **Update**
2. เปิด **Use webhook**
3. ปิด **Auto-reply messages**
4. กด **Verify** → ต้อง Success (route ตอบ 200 กับ verification ping)

## 5. Post-deploy checklist (ไล่ตามลำดับ)

| # | ขั้นตอน | ผลที่คาดหวัง |
|---|---|---|
| 1 | เปิด `https://your-domain.com/login` | หน้า login แสดง |
| 2 | ล็อกอิน | เข้า Dashboard |
| 3 | เพิ่ม expense จากเว็บ | ขึ้นรายการ |
| 4 | เพิ่ม income จากเว็บ | ขึ้นรายการ |
| 5 | LINE: ส่ง `อาหาร 120` | "บันทึกรายจ่ายแล้ว ฿120.00" + ขึ้นเว็บ |
| 6 | LINE: ส่งรูปสลิป | การ์ด "รอตรวจสอบ" + ปุ่ม |
| 7 | กด **ยืนยัน** | สถานะเปลี่ยน confirmed บนเว็บ |
| 8 | กด **ยกเลิก** (ส่งสลิปใหม่แล้วกด) | สถานะ cancelled, แถวไม่หาย |
| 9 | `/edit <id> 200 อาหาร ร้านใหม่` | "แก้ไขรายการแล้ว" ยัง pending |
| 10 | ส่งข้อความซ้ำ/redeliver | ไม่มีรายการซ้ำ (dedup) |
| 11 | POST webhook ไม่มี signature (curl) | ได้ 401 |
| 12 | mobile UI | ใช้งานได้ทุกหน้า |
| 13 | ดู log platform | ไม่มี secret/token/ยอดเงินปรากฏ |

## 6. Monitoring — structured logs

ทุก log เป็น JSON บรรทัดเดียว: `{"scope":"line_webhook","event":...,
"timestamp":...}` — ห้าม log: channel secret, access token, OCR key,
รูป, content URL, ยอดเงิน/ข้อมูลการเงินที่ไม่จำเป็น

| Event | ความหมาย / fields |
|---|---|
| `webhook_received` | รับ payload ผ่าน signature แล้ว `{received}` |
| `signature_verified` | HMAC ผ่าน |
| `webhook_signature_rejected` | ผิด → ตอบ 401 |
| `event_duplicate` | event ซ้ำถูกตัดทิ้ง `{count}` |
| `message_processed` | จบ 1 event สำเร็จ `{eventType}` |
| `image_downloaded` | `{contentType, byteLength}` |
| `ocr_started` | ก่อนเรียก OCR |
| `ocr_completed` | `{amountRead, confidence, durationMs}` |
| `ocr_failed` | `{ocrErrorKind, durationMs}` |
| `expense_pending` | สร้าง pending สำเร็จ |
| `expense_confirmed` / `expense_cancelled` / `expense_edited` | transition สำเร็จ |
| `line_reply_failed` | LINE API ตอบ error `{replyErrorKind}` |
| `event_failed` | `{eventType, webhookEventId, error}` |

### Metrics (derive จาก logs บน platform เช่น Vercel log drain / Datadog)

| Metric | วิธีคำนวณ |
|---|---|
| webhook count | count(`webhook_received`) |
| duplicate count | sum(`event_duplicate`.count) |
| OCR success rate | `ocr_completed` / (`ocr_completed`+`ocr_failed`) |
| OCR failure rate | ส่วนเหลือจากข้างบน (แยกตาม `ocrErrorKind`) |
| avg OCR duration | avg(`durationMs` ของ `ocr_completed`) |
| confirmation rate | `expense_confirmed` / `expense_pending` |
| LINE API error count | count(`line_reply_failed`) แยกตาม kind |

## 7. Error handling (พฤติกรรมที่การันตีไว้)

- **Webhook error** — log พร้อม `webhookEventId`, ตอบ 200 หลังผ่าน
  signature (ไม่ยั่วให้ LINE retry ซ้ำ), ประมวลผล idempotent เพราะ
  dedup ด้วย `webhookEventId` → ไม่มีข้อมูลซ้ำแม้ redeliver
- **OCR error** — ไม่สร้าง confirmed expense, ตอบให้ผู้ใช้พิมพ์เอง,
  buffer รูปหมดอายุเมื่อ scope จบ (ไม่มีการเขียนลง disk เลย)
- **LINE reply error** — log kind (ไม่ log body/token), รายการที่
  บันทึกไว้ถูกต้องเพราะ write เกิดก่อน reply หนึ่งครั้งพอดี

## 8. Security summary

- RLS เปิดทุกตาราง (migrations 001–007, 009, 011) · service-role ใช้
  เฉพาะ webhook + cron path ฝั่ง server
- ทุก confirm/edit/cancel กรอง `id + user_id + status='pending'`
  ใน WHERE — คนอื่นแตะไม่ได้ (not_found เหมือน id ไม่มี)
- รูป: ≤10MB, content-type ตรงตัว (jpeg/png/webp), timeout ทุก
  call, ไม่เก็บรูป/URL
- Headers: nosniff / DENY iframe / referrer-policy / permissions-policy
- Rate limit: อาศัย dedup + validation; ยังไม่มี app-level rate
  limiter (ดู known limitations)

## 9. Backup / Restore / ข้อมูลผู้ใช้

**Backup (Supabase):**
- Dashboard → Project Settings → Database → Backups: Pro plan มี
  daily automatic; Free plan ต้อง export เอง
- Manual: `supabase db dump --db-url "<connection string>" -f backup.sql`
  (ติดตั้ง Supabase CLI แล้ว login) — หรือ Dashboard → Table Editor →
  Export CSV รายตาราง

**Restore:**
- Automatic backup → Dashboard → Database → Backups → Restore
- ไฟล์ dump: `psql "<connection string>" -f backup.sql`

**Export ข้อมูลผู้ใช้รายคน:**
```sql
select * from public.expenses  where user_id = '<uuid>';
select * from public.incomes   where user_id = '<uuid>';
select * from public.budgets   where user_id = '<uuid>';
select * from public.recurring_bills where user_id = '<uuid>';
select * from public.financial_settings where user_id = '<uuid>';
```
(export เป็น CSV ได้จาก SQL Editor ของ Supabase)

**ลบข้อมูลผู้ใช้:** Authentication → Users → ลบ user → trigger
`on delete cascade` ลบ profiles/expenses/incomes/budgets/bills/
settings ให้อัตโนมัติ

**Audit log retention:** ระบบเก็บเพียง `updated_at` (moddatetime)
บนทุกตาราง — **ไม่มี audit log table** ถ้าต้องการ audit trail
จริง ให้เพิ่มในรอบถัดไป (จุดตัดสินใจ ไม่ใช่ของรอบนี้)

## 10. การ rotate secrets

**LINE access token:** LINE Developers Console → Messaging API →
Channel access token → **Revoke** อันเก่า → **Issue** ใหม่ → อัปเดต
`LINE_CHANNEL_ACCESS_TOKEN` บน platform → Redeploy (secret เก่า
ตายทันทีหลัง revoke — ทำตอน traffic น้อย)

**LINE channel secret:** เกิดจากการสร้าง channel — ถ้าต้อง rotate
จริง ต้องสร้าง OA/channel ใหม่แล้วเปลี่ยนทั้ง secret + token +
webhook ในคราวเดียว

**OCR key:** Google AI Studio → API keys → delete อันเก่า สร้างใหม่ →
อัปเดต `OCR_API_KEY` → Redeploy

**Supabase service-role key:** Dashboard → Settings → API → Reset
service_role key → อัปเดตทั้งเว็บ (`SUPABASE_SERVICE_ROLE_KEY`) และ
`discord-bot/.env` ถ้าบอทยังรัน

## 11. Known limitations

- แอดบัญชี LINE ↔ dashboard ยังเป็น SQL มือ (LINE Login UI คือรอบหน้า)
- `/edit` ทาง LINE แก้ได้เฉพาะ ยอด/หมวด/ร้าน (วันที่/โน้ตแก้บนเว็บ)
- ไม่มี app-level rate limiting (พึ่ง dedup + validation)
- ไม่มี audit log table (เก็บแค่ updated_at)
- Metrics derive จาก logs บน platform (ไม่มี metrics store ของตัวเอง)

## 12. UX round — Rich Menu / summary / notifications / monitoring

### Rich Menu (สร้างครั้งเดียวต่อ channel)

```bash
node scripts/line-setup-richmenu.mjs        # วาดภาพ + สร้าง + ตั้ง default
node scripts/line-setup-richmenu.mjs --dry  # วาดภาพอย่างเดียว (preview)
```

6 ปุ่ม: เพิ่มรายจ่าย · สรุปเดือนนี้ · เปิด Dashboard (URI) · เพิ่มรายรับ ·
บิลใกละถึง · ช่วยเหลือ — postback data สั้น ๆ `menu:<action>` ไม่มีข้อมูล
ลับ ใช้ `NEXT_PUBLIC_APP_URL` เป็นลิงก์ Dashboard

คำสั่งที่รองรับทางข้อความเพิ่ม: `/summary` `/bills` `/help` (หรือ
"ช่วยเหลือ"/"สรุปเดือนนี้") · `/income <ยอด> <ประเภท> [โน้ต]` · `/notify`
(+ `/notify bills|pending on|off`) — ทุกคำสั่งเช็ค account link เหมือนเดิม

### Scheduled notifications (migration 011 + CRON_SECRET)

1. รัน `supabase/migrations/011_create_notifications.sql` (สร้าง
   `notification_settings` + `notification_logs` — idempotency ผ่าน
   unique `(user_id, notification_type, period_key)`; migration แทนที่
   ตารางของ 010 และ drop ให้ถ้ามี)
2. ตั้ง `CRON_SECRET` ใน env
3. **Vercel**: `vercel.json` ลงทะเบียน cron 2 รอบ — เช้า 02:05 UTC
   (≈ 09:05 กรุงเทพฯ: สรุปรายเดือนวันที่ 1 + บิล + เกินงบ + สลิปค้าง)
   และเย็น 13:05 UTC (≈ 20:05: สรุปรายวัน) — ตั้ง `CRON_SECRET` ใน
   project env แล้ว Vercel จะยิงพร้อม header ให้เอง
4. **Local/self-host**: ยิงเองด้วย scheduler ใดก็ได้ (ตัว endpoint เลือก
   ชุดงานจากเวลากรุงเทพฯ เอง; `?force=1` = รันทุก job สำหรับทดสอบ):

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" \
  https://your-domain.com/api/notifications/cron/morning
curl -X POST -H "Authorization: Bearer $CRON_SECRET" \
  "https://your-domain.com/api/notifications/cron/evening?force=1"
```

พฤติกรรม (ผู้ใช้เปิด toggle ที่ /settings/notifications หรือ `/notify`
เท่านั้น — ค่าเริ่มต้นปิดทั้งหมด): สรุปรายวัน 20:00 · สรุปเดือนก่อน 09:00
วันที่ 1 · บิลเหลือ ≤3 วัน → 1 ครั้ง/บิล/รอบ · งบ ≥80% หรือเกิน →
1 ครั้ง/หมวด/เดือน · สลิป pending เกิน 24 ชม. → 1 ครั้ง/คน/วัน ·
push ล้มเหลว (block) = บันทึก failed + error_code ไม่ส่งซ้ำในรอบเดิม ·
**push นับโควตาข้อความรายเดือน** (แพ็กฟรี ~200 ข้อความ — ใช้ส่วนตัว
เหลือเฟือ)

### Error monitoring (SENTRY_DSN — optional)

ตั้ง `SENTRY_DSN` (รูปแบบ `https://<key>@o<org>.ingest.sentry.io/<project>`)
→ exceptions จาก webhook/cron ถูก forward เป็น envelope แบบ scrub แล้ว
(key ที่มี secret/token/api-key → `[redacted]`, mask Bearer, ตัด message
ยาว 500) · ไม่ตั้ง = log อยู่แค่ console ของ platform · ไม่มี SDK
dependency
