# Feature map

Every user-facing feature of the finance dashboard and how to prove
it. Start here; a proof that drives one entry point is incomplete
when this map lists others.

| Feature | File | Primary surface |
|---|---|---|
| เข้าสู่ระบบ (auth) | [auth.md](auth.md) | /auth/login (Workspace) |
| แดชบอร์ด (overview + charts) | [dashboard-overview.md](dashboard-overview.md) | / |
| รายจ่าย (expenses CRUD) | [expense-tracking.md](expense-tracking.md) | /expenses |
| การตั้งค่า (หมวดซ้าย เนื้อหาขวา) | [settings.md](settings.md) | /settings/* |
| หลายบัญชี (แท็บ บัญชีหลัก เงินโอน บัตรเครดิต) | [multi-account.md](multi-account.md) | /, /accounts |

บิลประจำมี `drive-bill-pay.mjs` และ `drive-bill-schedules.mjs` แต่ยังไม่มีหน้าแผนที่ · ยังไม่มี driver เฉพาะ: รายรับ, งบประมาณ — drive ด้วยวิธีเดียวกับ expense-tracking (ฟอร์ม + ตาราง)
