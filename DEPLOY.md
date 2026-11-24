# Deployment & Operations

เว็บใช้ Next.js, Supabase Auth และ Postgres พร้อม RLS รองรับเว็บและ SCB Statement

## ตรวจสอบก่อน deploy

รัน npm ci, npm run typecheck, npm run lint, npm test และ npm run build

## Environment

ใช้รายการใน .env.example:

- NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
- SUPABASE_SERVICE_ROLE_KEY เฉพาะ server สำหรับค้นหาชื่อผู้ใช้และลบบัญชี
- NEXT_PUBLIC_APP_URL เป็น URL จริงของเว็บ สำหรับ auth redirects
- SENTRY_DSN หากใช้ error monitoring

อย่า commit secrets หรือส่ง service-role key ไป browser

## ฐานข้อมูล

ติดตั้ง migration ตามลำดับถึง **037** ก่อน deploy frontend ชุดนี้ (037 = เป้าหมายออมและยอดตั้งต้นต่อบัญชี ดู [คู่มือ](docs/goals-account-balances.md); frontend ยังทำงานได้ถ้ายังไม่รัน 037 แต่สองฟีเจอร์นั้นจะใช้ไม่ได้)
ตรวจ 037 ด้วย supabase/verify/037_savings_goals_account_balances.sql
038 (`current_user_id`) ไม่บังคับ และไม่เปลี่ยนพฤติกรรมของแอป: ย้ายทุก policy และฟังก์ชันจาก `auth.uid()` ไปเรียก `public.current_user_id()` ที่เดียว เพื่อให้เปลี่ยนแหล่งตัวตนได้ภายหลัง ตรวจด้วย supabase/verify/038_current_user_id.sql migration ใหม่ต้องเรียก `public.current_user_id()` ห้ามเรียก `auth.uid()` ตรง ๆ
ตรวจ SPayLater ด้วย supabase/verify/035_installment_plans.sql และ supabase/verify/036_installment_statement_reconciliation.sql
ไม่มี migration ลบรายการเงินหรือข้อมูลเชื่อมต่อเดิมในรอบถอดช่องทางแชท

## Deploy

Vercel: import repository, ตั้ง environment แล้ว deploy ใช้ region sin1
`@pongpakbn/*` ติดตั้งจาก GitHub Packages (private) จึงต้องตั้ง env `NPM_RC` บน Vercel (Production และ Preview) เป็นเนื้อหา `.npmrc` ทั้งไฟล์ (Vercel ไม่อ่าน `NODE_AUTH_TOKEN`; ดู "Using private dependencies with Vercel"):

```
registry=https://registry.npmjs.org
@pongpakbn:registry=https://npm.pkg.github.com/
//npm.pkg.github.com/:_authToken=<GitHub token สิทธิ์ read:packages>
```

CI ไม่ต้องใช้ token ส่วนตัว: แต่ละ package `@pongpakbn/*` ให้สิทธิ์ Actions access (Read) กับ repo นี้ จึงใช้ `GITHUB_TOKEN` ของ workflow ได้
ไม่มี Vercel Cron ใน vercel.json แล้ว
สำหรับ Node server ใช้ npm run build และ npm start หลัง HTTPS reverse proxy

## การเลิกใช้ช่องทางแชท

โค้ดเว็บชุดนี้ไม่มี Discord OAuth, LINE webhook หรือ API ส่งแจ้งเตือน
ลิงก์ /settings/integrations และ /settings/notifications กลับไป /settings
ไม่ต้องตั้งค่า LINE, Discord, OCR หรือ CRON_SECRET สำหรับเว็บอีก
โมดูลช่วยงานแชท/OCR ที่ยังเก็บอยู่ไม่มี entrypoint ในเว็บ

การถอดจาก source จะมีผลกับ production หลัง deploy เท่านั้น
หากมี Discord bot, tunnel หรือ scheduler ที่รันแยกจากเว็บ ให้หยุด service นั้น
และปิด webhook ใน LINE Console เมื่อเลิกใช้งาน deployment เดิมแล้ว
รายการประวัติยังเก็บค่า source เดิมไว้ เพื่อแสดงและส่งออกได้ถูกต้อง

## ตรวจหลัง deploy

- เข้าสู่ระบบ และเพิ่ม/แก้ไขรายรับ รายจ่าย บิล และงบประมาณ
- นำเข้า SCB Statement และตรวจรายการซ้ำก่อนบันทึก
- สร้างแผนผ่อน เชื่อมยอดชำระ และตรวจยอดเงินใช้ได้
- ตั้งค่าเหลือโปรไฟล์ ความปลอดภัย การเงิน การแสดงผล และเกี่ยวกับระบบ
- URL ตั้งค่าเดิม redirect ถูกต้อง และ API แชท/cron เดิมตอบ 404
- ทดสอบผู้ใช้สองบัญชีแยกข้อมูลกัน และทดสอบจอมือถือ

บันทึก deploy เก่าใน docs/deployments/ และ devlog เป็นประวัติของรุ่นก่อน
