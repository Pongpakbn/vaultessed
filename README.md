# vaultessed

แอปการเงินส่วนตัว ใช้เอง repo นี้เป็น private และเปิด public แค่ชั่วคราวตอนแก้ไข

[![CI](https://github.com/Pongpakbn/vaultessed/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/Pongpakbn/vaultessed/actions/workflows/ci.yml) · [เปิดแอป](https://vaultessed.vercel.app) · [คู่มือการทำงาน](docs/app-guide.md) · [Deploy](DEPLOY.md) · [ดีไซน์](DESIGN.md)

> [!IMPORTANT]
> ตอนเปิด public ทุกคนเห็นทั้งโค้ดและประวัติ git ห้าม commit รหัสผ่าน token หรือข้อมูลการเงินจริง แม้จะลบออกใน commit ถัดไป

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.webp">
  <img src="docs/images/overview-light.webp" alt="หน้า Overview แสดงเงินที่ใช้ได้ รายรับ รายจ่าย และบิลที่ใกล้ครบกำหนด">
</picture>

ภาพนี้ใช้ข้อมูลตัวอย่าง

## กลับมาทำงานต่อ

ต้องมี Node.js 22.12 ขึ้นไป และ GitHub token สิทธิ์ `read:packages` ที่เข้าถึงแพ็กเกจ `@pongpakbn/*` ได้ เพราะ design system เป็นแพ็กเกจ private

1. ใส่ token ใน `~/.npmrc` ของเครื่อง ห้ามใส่ใน repo

   ```ini
   //npm.pkg.github.com/:_authToken=<token>
   ```

2. ติดตั้งแล้วเปิดแอปที่ <http://localhost:4000>

   ```bash
   npm install
   npm run dev
   ```

ถ้ายังไม่ตั้งค่า environment แอปจะเปิดใน **demo mode** ด้วยข้อมูลตัวอย่าง และไม่บันทึกอะไร

ถ้าจะใช้ข้อมูลจริง ให้คัดลอก `.env.example` เป็น `.env.local` แล้วเติมค่า Supabase, Postgres และ Workspace sign-in จากนั้นติดตั้งฐานข้อมูลตาม [DEPLOY.md](DEPLOY.md)

> [!WARNING]
> Migration 001 และ 003–007 ขึ้นต้นด้วย `DROP TABLE` ใช้กับฐานข้อมูลใหม่เท่านั้น ห้ามรันซ้ำกับฐานที่มีข้อมูล

## คำสั่ง

| คำสั่ง | หน้าที่ |
| --- | --- |
| `npm run dev` | เปิดแอปที่พอร์ต 4000 |
| `npm run typecheck` | ตรวจ TypeScript |
| `npm run lint` | ESLint และ Stylelint |
| `npm test` | รันเทสต์ด้วย Vitest |
| `npm run check:workspace` | ตรวจตามกฎของ design system |
| `npm run build` | สร้าง production build |
| `npm run db -- <คำสั่ง>` | เรียก Supabase CLI กับฐานที่เชื่อมไว้ |

## ส่งขึ้นเว็บจริง

1. แตก branch แล้วเปิด pull request
2. รอ CI ผ่าน (typecheck, lint, check:workspace, test, build) และดู preview ของ Vercel
3. ถ้ามี migration ใหม่ ดูลำดับการติดตั้งใน [DEPLOY.md](DEPLOY.md) ก่อน merge
4. merge เข้า `master` แล้ว Vercel จะ deploy ขึ้น production ทันที

## โครงสร้าง

| ส่วน | เทคโนโลยี | อยู่ที่ |
| --- | --- | --- |
| หน้าเว็บ | Next.js 16 (App Router), React 19, TypeScript | `src/app/(app)/`, `src/components/` |
| UI | Tailwind CSS 4, Workspace Design System, Recharts | `src/app/globals.css`, `src/components/ui/` |
| API `/api/v1` | Hono, Zod, Drizzle | `src/server/` |
| การคำนวณการเงิน | TypeScript ล้วน มีเทสต์กำกับ | `src/lib/finance/` |
| อ่าน Statement | pdf.js ในเบราว์เซอร์ | `src/lib/statements/` |
| ฐานข้อมูล | Supabase Postgres พร้อม RLS | `supabase/migrations/`, `supabase/verify/` |

ตอนพัฒนา ดูสเปก API ได้ที่ `/api/v1/openapi.json`

## เรื่องที่ลืมง่าย

- **เงินที่ใช้ได้** = ยอดเงินปัจจุบัน หักบิลและงวดผ่อนถึงวันรับเงินรอบถัดไป เงินสำรอง และเงินที่ตั้งใจออม สูตรอยู่ใน `src/lib/finance/safe-to-spend.ts`
- **Statement** อ่านในเบราว์เซอร์ ได้เฉพาะ SCB และไม่รองรับไฟล์ภาพสแกน ไม่เก็บ PDF หรือรหัสเปิดไฟล์
- **หมวด วิธีชำระ และประเภทรายรับ** เก็บเป็นภาษาไทย แล้วแปลตอนแสดงผลที่ `src/lib/stored-labels.ts`
- **รูปบนบัตร** เก็บในเบราว์เซอร์ของเครื่องนั้น เปิดจากเครื่องอื่นจึงไม่เห็นรูป
- **วันที่** ใช้เวลาไทย และสกุลเงินเป็นบาท

## เอกสาร

- [คู่มือการทำงานของแอป](docs/app-guide.md)
- [กติกาการเงิน บิล และงวดผ่อน](docs/finance-workflows.md)
- [หลายบัญชีและเงินโอน](docs/multi-account.md)
- [เป้าหมายออมและยอดต่อบัญชี](docs/goals-account-balances.md)
- [หมวดวิเคราะห์ เงินคืน และจุดตัดยอด](docs/transaction-analysis.md)
- [จัดหมวดหลายรายการ](docs/bulk-categories.md)
- [ติดตั้งการนำเข้า SCB Statement](docs/scb-statement-migration.md)
- [Deploy และดูแลระบบ](DEPLOY.md)
