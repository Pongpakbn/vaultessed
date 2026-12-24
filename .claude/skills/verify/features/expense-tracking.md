# Expense tracking — บันทึก/แก้ไข/ลบรายจ่าย

## Sub-features

- เพิ่มรายจ่าย (ฟอร์ม: จำนวน, วันที่, ร้าน ≤100, หมวด, บัญชี · ใน "More details": เวลา, วิธีจ่าย, สถานะ, หมายเหตุ ≤200)
- รายการโหลดทีละเดือน (ตัวกรอง "Month") · ตารางแบ่งหน้า หน้าละ 10 แถว
- กดแถวเปิดรายละเอียด: แก้ไข จัดหมวด ลบ (ลบมีกล่องยืนยัน)
- เฉพาะ "confirmed" เท่านั้นที่นับเข้ายอดรวม

## How to get to it (user POV)

เมนู "Transactions" → "Add cash entry" → กรอกฟอร์ม → บันทึก · บนมือถือมีปุ่มนี้เหมือนกัน หรือกด + ที่แถบล่าง → "Add cash expense" (`/expenses?add=1`)

## Driving it with the harness

`drive.mjs` ขั้น 4 ครอบคลุมการเพิ่มเต็ม flow จนเห็นแถว "verify drive" แล้วลบออก

`drive-expenses-month.mjs` — ตัวเลือกเดือน, แบ่งหน้า, ขีดจำกัดของฟอร์ม (เพิ่มแถว note = "month-drive" ผ่าน API ของแอปแล้วลบทิ้งเสมอ)

ตรวจว่าเขียนลง DB จริง: `await api(page, "GET", "/expenses?scope=all")` จาก `session.mjs`

## Gotchas

- หมวดหมู่เป็น base-ui Select ไม่ใช่ `<select>` — ต้องคลิก trigger
  (`#expense-category`) แล้วคลิก `[role=option]` ไม่ใช่ `page.selectOption`
- ปุ่ม submit อยู่ใน dialog: `div[role=dialog] button[type=submit]`
- react-hooks/set-state-in-effect เป็น error-level lint ของ repo —
  ถ้าแตะ state ใน effect ให้ใช้ key-remount แทน
