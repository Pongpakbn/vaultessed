# Deployment & Operations

เว็บใช้ Next.js, Supabase Auth และ Postgres พร้อม RLS รองรับเว็บและ SCB Statement

## ตรวจสอบก่อน deploy

รัน npm ci, npm run typecheck, npm run lint, npm test และ npm run build

## Environment

ใช้รายการใน .env.example:

- NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
- SUPABASE_SERVICE_ROLE_KEY เฉพาะ server สำหรับลบบัญชี
- WDS_AUTH_APP_URL, WDS_AUTH_HUB_URL, WDS_AUTH_ISSUER_URL, WDS_AUTH_CLIENT_ID, WDS_AUTH_CLIENT_SECRET สำหรับล็อกอินผ่าน Workspace (SSO) ถ้าไม่ตั้งบน production แอปตอบ 503 ไม่ปล่อยเปิด ดูขั้นตอนฝั่งเจ้าของใน docs/architecture/13-auth-sso.md ของ design system ตั้งหลัง Workspace เปิด OAuth client ของ vaultessed แล้วเท่านั้น
- WDS_AUTH_ALLOWED_USER_IDS (ไม่บังคับ) จำกัดให้เฉพาะ user id ที่ระบุเข้าได้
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

เว็บนี้ไม่มีบอทแชท การแจ้งเตือน หรือ OCR แล้ว (โค้ดถูกลบออกจาก source ทั้งหมด)
ลิงก์ /settings/integrations และ /settings/notifications กลับไป /settings
ไม่ต้องตั้งค่า Discord, OCR หรือ CRON_SECRET สำหรับเว็บ

ฐานข้อมูล: รัน migration **039** (ลบตารางและคอลัมน์ของช่องทางแชทเดิม และเปลี่ยนที่มาของรายการเดิมเป็น "แชท")
แล้วรัน **040** (เปลี่ยนชื่อหมวด "บิล" เป็น "สาธารณูปโภค") ตามลำดับ ก่อน deploy โค้ดชุดนี้

**041** (ประเภทบัญชี ธนาคาร เลข 4 ตัวท้าย และการลบ/ซ่อนบัญชี): โค้ดชุดใหม่ใช้งานได้ก่อนรัน 041
แต่ยังเพิ่มบัญชีแบบมีรายละเอียด แก้ไข หรือลบบัญชีไม่ได้ (แอปจะแจ้งว่าต้องติดตั้ง 041) รันด้วย `db push --dry-run` แล้ว `db push` และตรวจด้วย `supabase/verify/041_account_details.sql`

**053** (งวดบิลที่จ่ายแล้ว): รันหลัง 052 โค้ดชุดใหม่ใช้งานได้ก่อนรัน รายละเอียดอยู่ใน [กติกาการเงิน](docs/finance-workflows.md)

1. **ก่อนรัน 053** ให้รัน `supabase/verify/053_before_bill_paid_periods.sql` (อ่านอย่างเดียว) เพื่อดูงวดที่จะกลับมาขึ้นค้าง ถ้าไม่มีแถว แปลว่าไม่มีงวดเก่ากลับมา
2. ให้เจ้าของดูทีละแถวว่าค้างจริงหรือไม่ แล้วค่อยรัน 053
3. หลังรัน ตรวจด้วย `supabase/verify/053_bill_paid_periods.sql` คำสั่งแรกต้องเป็น `true` ทุกคอลัมน์ คำสั่งที่สองต้องได้งวดชุดเดียวกับข้อ 1

งวดที่จ่ายแล้วและมีรายจ่ายอยู่ในแอป ให้กด "Mark paid" แล้วเชื่อมกับรายจ่ายนั้น
งวดที่ไม่ใช่หนี้จริงและไม่มีรายจ่ายให้เชื่อม ให้ตั้ง `settled_through` ของบิลนั้นเป็นวันสุดท้ายของงวดที่ไม่ค้างจริง (ทำได้หลังรัน 053 เพราะคอลัมน์เพิ่งถูกสร้าง):

```sql
update public.recurring_bills set settled_through = '<วันสุดท้ายของงวด>'
where id = '<bill_id>' and (settled_through is null or settled_through < '<วันสุดท้ายของงวด>');
```

> [!WARNING]
> ทุกงวดของบิลนั้นจนถึงวันที่ตั้งจะถือว่าจบแล้ว จึงต้องไม่มีงวดที่ค้างจริงก่อนหรือตรงกับวันนั้น ถ้ามี ให้บันทึกจ่ายงวดนั้นก่อน
> คำสั่งนี้แก้ฐานจริง ต้องให้เจ้าของอนุมัติก่อนทุกครั้ง

**054** (คืนยอดแผนเมื่อยกเลิกผูกงวดผ่อน): ไม่แก้ข้อมูลเดิม รันก่อนหรือหลัง deploy ก็ได้ แต่ก่อนรัน งวดที่ยกเลิกการผูกจะยังค้างที่ยอดจ่ายจริง
ตรวจด้วย `supabase/verify/054_restore_planned_installment_amount.sql`

หากเคยมี bot, tunnel หรือ scheduler รันแยกจากเว็บ ให้หยุด service นั้น
รายการย้อนหลังยังอยู่ครบ

## ตรวจหลัง deploy

- เข้าสู่ระบบ และเพิ่ม/แก้ไขรายรับ รายจ่าย บิล และงบประมาณ
- นำเข้า SCB Statement และตรวจรายการซ้ำก่อนบันทึก
- สร้างแผนผ่อน เชื่อมยอดชำระ และตรวจยอดเงินใช้ได้
- ตั้งค่าเหลือโปรไฟล์ ความปลอดภัย การเงิน การแสดงผล และเกี่ยวกับระบบ
- URL ตั้งค่าเดิม redirect ถูกต้อง และ API แชท/cron เดิมตอบ 404
- ทดสอบผู้ใช้สองบัญชีแยกข้อมูลกัน และทดสอบจอมือถือ

บันทึก deploy เก่าใน docs/deployments/ และ devlog เป็นประวัติของรุ่นก่อน
