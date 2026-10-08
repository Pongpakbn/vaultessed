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

## เอกสารที่เกี่ยวข้อง

- [DEPLOY.md](DEPLOY.md) — คู่มือ deploy + ops + monitoring
- [docs/known-issues.md](docs/known-issues.md) — ปัญหาที่รู้แล้ว
- [discord-bot/](discord-bot/) — บอท Discord และคู่มือของตัวเอง
