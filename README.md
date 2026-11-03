# Finance Dashboard

แดชบอร์ดการเงินส่วนบุคคล — บันทึกรายรับ/รายจ่าย บิลประจำ งบประมาณต่อหมวด
Safe-to-Spend และรับข้อมูลผ่าน LINE (ข้อความ + สลิป OCR) และ Discord

## Stack

- **Next.js 16 (App Router)** + React 19 + TypeScript
- **Tailwind CSS 4** + design tokens ใน `src/styles/tokens/` (colors, typography, spacing)
- **Supabase** (Postgres + Auth + RLS — ทุกตารางกรองตาม `auth.uid()`)
- **recharts** (โหลดแบบ lazy ต่อกราฟ), **@base-ui/react** primitives
- **LINE Messaging API** (webhook + push สำหรับแจ้งเตือน), **Discord bot** (อยู่ใน `discord-bot/`)

## Getting started

```bash
npm install
cp .env.example .env.local   # แล้วเติมค่าจริง
npm run dev                  # รันที่ http://localhost:4000
```

## คำสั่งหลัก

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest run
npm run build       # next build
```

## โครงสร้างสำคัญ

| เส้นทาง | หน้าที่ |
| --- | --- |
| `src/app/(app)/` | หน้าหลักทั้งหมดหลัง login (dashboard, expenses, incomes, bills, budgets, settings) |
| `src/lib/data/` | data layer — ไฟล์เดียวต่อตาราง, ทุก query ผ่าน RLS, error เป็น typed |
| `src/lib/data/*-core.ts` | shared cores ที่ Discord bot กับ LINE ใช้ร่วมกับเว็บ (ตัวเลขตรงกันเสมอ) |
| `src/hooks/use-*-source.ts` | state machine real/mock ต่อหน้า |
| `src/lib/line/` | LINE webhook (HMAC verify, dedup, after()), parser, messages |
| `src/jobs/` | notification jobs รันผ่าน Vercel Cron (`/api/notifications/cron/*`) |
| `supabase/migrations/` | schema + RLS (รันผ่าน SQL Editor ตามลำดับเลข) |

## นำเข้า SCB Statement

ปุ่ม **นำเข้า Statement** ในหน้ารายรับและรายจ่ายเปิด `/statements`:
เลือก PDF จาก SCB EASY แล้วกรอกรหัสเปิดเอกสารได้โดยตรง การถอดรหัสและอ่านข้อความทำในเบราว์เซอร์
ไฟล์และรหัสไม่ถูกส่งไป API หรือเก็บในระบบ รองรับไฟล์ไม่เกิน 20 MB / 100 หน้า / 2,000 รายการ

ตัวอ่านใช้ตำแหน่งคอลัมน์ถอน/ฝากและยอดคงเหลือ แสดงรายการแบบอ่านอย่างเดียว ไม่มีช่องแก้ไขประเภทหรือหมวดหมู่
แถวที่ยังแยกเงินเข้า–ออกไม่ได้จะแสดงไว้แต่ยังเลือกนำเข้าไม่ได้ หมวดหมู่ภายในแอปใช้ค่าเริ่มต้น “อื่น ๆ”
วันที่ปีสองหลักต้องมีปีเต็มในเอกสารให้เทียบ ยังไม่รองรับ OCR สำหรับไฟล์ภาพสแกน
มีข้อความต้นฉบับให้ตรวจสอบ และแจ้งเมื่อมีแถวที่อ่านไม่สำเร็จ
ต้องเลือกรายการและยืนยันว่าตรวจสอบแล้วก่อนบันทึกจริง ซึ่งต้องเข้าสู่ระบบ

ผลตรวจแสดงจำนวนแถวที่อ่านได้/อ่านขาด การเทียบยอดคงเหลือรายแถว ยอดเงินเข้า–ออก และยอดต้นงวด–ปลายงวด
หากยอดไม่ตรง มีแถวอ่านขาด หรือลำดับวันที่ไม่รองรับ จะยังบันทึกไม่ได้
หากขาดยอดต้นงวดหรือปลายงวด จะแสดงว่าตรวจได้บางส่วน และต้องตรวจเทียบ PDF เองก่อนเลือกรายการ

**ต้องรัน `supabase/migrations/031_statement_provenance.sql` ก่อนใช้การบันทึกเวอร์ชันนี้**
ดูขั้นตอนรัน SQL และตรวจผลใน [คู่มือติดตั้ง SCB Statement](docs/scb-statement-migration.md)
การบันทึกผ่าน RLS เดิม โดยใช้ `source = import_scb` และ `statement_origin` เพื่อเก็บวันที่ ยอดเงิน ทิศทาง
หน้าเอกสาร ยอดคงเหลือ ข้อความต้นฉบับของแถว และลายนิ้วมือไฟล์ ไม่เก็บ PDF หรือรหัสผ่าน
รายการเหล่านี้เปิดดูข้อมูลต้นฉบับได้ และแก้ไขไม่ได้ทั้งใน UI, data layer และ PostgreSQL trigger
ยังลบรายการผ่านขั้นตอนยืนยันเดิมได้ การนำเข้ารุ่นก่อนที่ระบุได้จาก ID และหมายเหตุจะถูกล็อกด้วย
แต่จะแจ้งว่าไม่มีข้อมูลต้นฉบับครบถ้วน (legacy) ไม่สร้างข้อมูลที่หายไปขึ้นมาใหม่

ID ของรายการผูกกับผู้ใช้ ลายนิ้วมือไฟล์ และแถวต้นฉบับ เพื่อข้ามรายการจาก PDF เดิมที่เคยบันทึกแล้ว
การตรวจซ้ำนี้ไม่ครอบคลุมสลิป รายการที่กรอกเอง หรือ PDF ที่ออกใหม่แม้เป็นธุรกรรมเดียวกัน
การบันทึกเป็นรายแถว หากสะดุด รายการที่สำเร็จจะยังอยู่และลองนำเข้ารายการที่เหลือต่อได้

## เอกสารที่เกี่ยวข้อง

- [กติกาการเงิน บิล และคัดลอกงบ](docs/finance-workflows.md) — วิธีใช้และ migration 032
- [หมวดวิเคราะห์ บัญชี เงินโอน เงินคืน และจุดตัดยอด](docs/transaction-analysis.md) — วิธีใช้และ migration 033 (ต้องติดตั้งก่อนใช้โค้ดชุดนี้)
- [จัดหมวดหลายรายการและจำกฎร้านค้า](docs/bulk-categories.md) — เลือกข้ามหน้า จัดหมวดเป็นชุด และกฎสำหรับ Statement ถัดไป (migration 034)
- [DEPLOY.md](DEPLOY.md) — คู่มือ deploy + ops + monitoring
- [docs/known-issues.md](docs/known-issues.md) — ปัญหาที่รู้แล้ว
- [discord-bot/](discord-bot/) — บอท Discord และคู่มือของตัวเอง
