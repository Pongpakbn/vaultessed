# Feature map

Every user-facing feature of the finance dashboard and how to prove
it. Start here; a proof that drives one entry point is incomplete
when this map lists others.

| Feature | File | Primary surface |
|---|---|---|
| สมัคร/เข้าสู่ระบบ (auth) | [auth.md](auth.md) | /login, /register |
| แดชบอร์ด (overview + charts) | [dashboard-overview.md](dashboard-overview.md) | / |
| รายจ่าย (expenses CRUD) | [expense-tracking.md](expense-tracking.md) | /expenses |
| การตั้งค่า (หมวดซ้าย เนื้อหาขวา, เปลี่ยนรหัสผ่าน) | [settings.md](settings.md) | /settings/* |
| หลายบัญชี (แท็บ บัญชีหลัก เงินโอน บัตรเครดิต) | [multi-account.md](multi-account.md) | /, /accounts |

ไม่ได้ทำแผนที่ไว้ (ยังไม่มี driver เฉพาะ): รายรับ, บิลประจำ, งบ
ประมาณ — drive ด้วยวิธีเดียวกับ expense-tracking (ฟอร์ม + ตาราง)
