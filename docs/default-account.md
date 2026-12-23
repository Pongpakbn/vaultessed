# บัญชีหลัก (migration 042)

## ใช้ทำอะไร

บัญชีหลักคือบัญชีที่ระบบเลือกให้เป็นค่าเริ่มต้นตอนบันทึกรายการ (เริ่มใช้ใน PR ถัดไปตาม [multi-account-spec.md](multi-account-spec.md))
ผู้ใช้มีบัญชีหลักได้อย่างมากหนึ่งบัญชี

- บัญชีแรกที่สร้างเป็นบัญชีหลักให้เอง บัญชีถัดไปไม่เป็น
- หน้า `/accounts`: เมนู … ของบัญชี → "ตั้งเป็นบัญชีหลัก" ป้าย "บัญชีหลัก" ข้างชื่อ บัญชีหลักอยู่บนสุดของรายการ
- ซ่อนบัญชีหลัก (บัญชีที่มีประวัติจะถูกซ่อนแทนการลบ) แล้วจะไม่มีบัญชีหลัก ระบบไม่เลือกบัญชีใหม่ให้ หน้าบัญชีแสดงข้อความให้เลือกเอง
- แสดงบัญชีที่ซ่อนกลับมา ไม่ได้ทำให้เป็นบัญชีหลักอัตโนมัติ

## ไฟล์

| ไฟล์ | หน้าที่ |
| --- | --- |
| [042_default_account.sql](../supabase/migrations/042_default_account.sql) | คอลัมน์ `is_default`, unique index บางส่วน, constraint ห้ามซ่อนบัญชีหลัก, trigger บัญชีแรก, RPC `set_default_account` / `clear_default_account`, แก้ `remove_financial_account` |
| [042 สำหรับตรวจสอบ](../supabase/verify/042_default_account.sql) | อ่านอย่างเดียว ทุกคอลัมน์ควรเป็น `true` |

## วิธีติดตั้ง

1. ติดตั้ง migration ถึง `041` แล้ว
2. Supabase → **SQL Editor** → คัดลอก `supabase/migrations/042_default_account.sql` ทั้งไฟล์ (ตั้งแต่ `begin;` ถึง `commit;`) แล้วกด **Run**
3. รัน `supabase/verify/042_default_account.sql` ผลทุกคอลัมน์ต้องเป็น `true`
4. Deploy frontend

migration รันซ้ำได้ ไม่แก้ข้อมูลเดิม บัญชีที่มีอยู่ก่อนหน้า**ไม่ถูกตั้งเป็นบัญชีหลักให้** (trigger ทำงานเฉพาะตอนสร้างบัญชีใหม่) ผู้ใช้เลือกเองที่หน้าบัญชี

**ถ้า deploy frontend ก่อนรัน migration:** หน้าบัญชียังใช้ได้ ไม่มีป้ายและเมนูบัญชีหลัก

## ความปลอดภัย

- RPC ทั้งสองเป็น `security invoker` ใช้ RLS เจ้าของเดิมของ `financial_accounts` anon เรียกไม่ได้
- ผู้ใช้ตั้งบัญชีของผู้อื่น หรือบัญชีที่ซ่อนอยู่เป็นบัญชีหลักไม่ได้ (`account_not_found`)
- ทดสอบด้วย PGlite ใน `src/lib/data/default-account-sql.test.ts`
