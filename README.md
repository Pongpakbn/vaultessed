<div align="center">

<img src="public/brand/logo.png" alt="" width="96" height="96">

# vaultessed

แอปการเงินส่วนบุคคลที่ตอบคำถามเดียวให้ชัด: **ตอนนี้ใช้เงินได้อีกเท่าไร**

[![CI](https://github.com/Pongpakbn/vaultessed/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/Pongpakbn/vaultessed/actions/workflows/ci.yml)

[เปิดแอป](https://vaultessed.vercel.app) · [คู่มือการทำงาน](docs/app-guide.md) · [Deploy](DEPLOY.md) · [ดีไซน์](DESIGN.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.webp">
  <img src="docs/images/overview-light.webp" alt="หน้า Overview แสดงเงินที่ใช้ได้ รายรับ รายจ่าย และบิลที่ใกล้ครบกำหนด">
</picture>

ภาพทั้งหมดในหน้านี้ใช้ข้อมูลตัวอย่าง

## ทำอะไรได้บ้าง

- **Safe to spend:** ยอดเงินปัจจุบัน หักบิลและงวดผ่อนถึงวันรับเงินรอบถัดไป เงินสำรอง และเงินที่ตั้งใจออม แมวบนการ์ดเปลี่ยนฉากตามสถานะ
- **นำเข้า Statement:** อ่าน PDF จาก SCB EASY ในเบราว์เซอร์ ไฟล์และรหัสผ่านไม่ถูกส่งออกจากเครื่อง ตรวจยอดและรายการที่อาจซ้ำก่อนบันทึก
- **บัญชีและบัตร:** แยกยอดแต่ละบัญชี จับคู่เงินโอนระหว่างบัญชี และแต่งบัตรด้วยรูป สี หรือลาย
- **บิล งวดผ่อน และงบ:** เห็นยอดค้างและยอดที่ใกล้ครบกำหนด ตั้งงบต่อหมวด และตั้งเป้าหมายออม
- **รายงาน:** มูลค่าสุทธิ รายรับรายจ่ายรายเดือน สัดส่วนตามหมวด และส่งออก CSV

<table>
  <tr>
    <td width="38%"><img src="docs/images/reports.webp" alt="หน้า Reports แสดงมูลค่าสุทธิและกราฟรายเดือน"></td>
    <td width="38%"><img src="docs/images/cards.webp" alt="หน้า Accounts & cards แสดงบัตรและยอดของแต่ละบัญชี"></td>
    <td width="24%"><img src="docs/images/phone.webp" alt="หน้า Overview บนมือถือ"></td>
  </tr>
</table>

## เริ่มใช้งานบนเครื่อง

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

CI รันชุดเดียวกันนี้ทุก pull request การ merge เข้า `master` จะ deploy ขึ้น production ผ่าน Vercel ทันที

## โครงสร้าง

| ส่วน | เทคโนโลยี | อยู่ที่ |
| --- | --- | --- |
| หน้าเว็บ | Next.js 16 (App Router), React 19, TypeScript | `src/app/(app)/`, `src/components/` |
| UI | Tailwind CSS 4, Workspace Design System, Recharts | `src/app/globals.css`, `src/components/ui/` |
| API `/api/v1` | Hono, Zod, Drizzle | `src/server/` |
| การคำนวณการเงิน | TypeScript ล้วน มีเทสต์กำกับ | `src/lib/finance/` |
| อ่าน Statement | pdf.js ในเบราว์เซอร์ | `src/lib/statements/` |
| ฐานข้อมูล | Supabase Postgres พร้อม RLS | `supabase/migrations/`, `supabase/verify/` |

ตอนพัฒนา เปิดเอกสาร API ได้ที่ `/api/v1/docs`

## ข้อมูลและความเป็นส่วนตัว

- ทุกตารางการเงินใช้ RLS แยกข้อมูลตามผู้ใช้ และ API กรองตามผู้ใช้อีกชั้น
- ไม่เก็บไฟล์ PDF หรือรหัสเปิด Statement
- รูปบนบัตรเก็บในเบราว์เซอร์ของเครื่องนั้น ไม่ส่งขึ้นเซิร์ฟเวอร์ เปิดจากเครื่องอื่นจึงไม่เห็นรูป

## ข้อจำกัดตอนนี้

- อ่าน Statement ได้เฉพาะ SCB และยังไม่รองรับไฟล์ภาพสแกน
- หน้าจอเป็นภาษาอังกฤษ สกุลเงินบาท และใช้เวลาไทย

## เอกสารเพิ่มเติม

- [คู่มือการทำงานของแอป](docs/app-guide.md)
- [กติกาการเงิน บิล และงวดผ่อน](docs/finance-workflows.md)
- [หลายบัญชีและเงินโอน](docs/multi-account.md)
- [เป้าหมายออมและยอดต่อบัญชี](docs/goals-account-balances.md)
- [หมวดวิเคราะห์ เงินคืน และจุดตัดยอด](docs/transaction-analysis.md)
- [จัดหมวดหลายรายการ](docs/bulk-categories.md)
- [ติดตั้งการนำเข้า SCB Statement](docs/scb-statement-migration.md)
- [Deploy และดูแลระบบ](DEPLOY.md)
